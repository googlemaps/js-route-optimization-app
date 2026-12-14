/*
Copyright 2026 Google LLC

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    https://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

import type { Client } from "@modelcontextprotocol/client";
import {
  type Content,
  type FunctionCall,
  type FunctionDeclaration,
  GoogleGenAI,
  type Part,
} from "@google/genai";

import { log } from "../logging";
import { connectRouteOptimizationMcpClient } from "./mcp-client";
import { type Skill, loadRouteOptimizationSkill, readSkillReference } from "./skills";

const DEFAULT_MODEL = "gemini-3.5-flash";
const DEFAULT_LOCATION = "global";
const DEFAULT_MAX_TURNS = 15;

const READ_SKILL_REFERENCE_TOOL = "read_skill_reference";

type McpTool = Awaited<ReturnType<Client["listTools"]>>["tools"][number];
type McpCallToolResult = Awaited<ReturnType<Client["callTool"]>>;

export interface AgentToolCall {
  name: string;
  args: Record<string, unknown>;
  isError: boolean;
  result: unknown;
}

export interface AgentChatResult {
  message: string;
  history: Content[];
  toolCalls: AgentToolCall[];
  scenario?: Record<string, unknown>;
  solution?: unknown;
}

let genAI: GoogleGenAI | undefined;

function getGenAI(projectId: string): GoogleGenAI {
  if (!genAI) {
    genAI = new GoogleGenAI({
      vertexai: true,
      project: projectId,
      location: process.env.VERTEX_AI_LOCATION?.trim() || DEFAULT_LOCATION,
    });
  }
  return genAI;
}

function getMaxTurns(): number {
  const value = parseInt(process.env.AGENT_MAX_TURNS ?? "", 10);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_MAX_TURNS;
}

async function listAllMcpTools(client: Client): Promise<McpTool[]> {
  const tools: McpTool[] = [];
  let cursor: string | undefined;
  do {
    const page = await client.listTools(cursor ? { cursor } : undefined);
    tools.push(...page.tools);
    cursor = page.nextCursor;
  } while (cursor);
  return tools;
}

function toFunctionDeclaration(tool: McpTool): FunctionDeclaration {
  const parametersJsonSchema: Record<string, unknown> = { ...tool.inputSchema };
  delete parametersJsonSchema.$schema;
  return {
    name: tool.name,
    description: tool.description ?? tool.title ?? tool.name,
    parametersJsonSchema,
  };
}

function buildSystemInstruction(skill: Skill, projectId: string, mcpToolNames: string[]): string {
  return `You are a route optimization assistant embedded in the Fleet Routing App.

The following agent skill is active. Follow its instructions.

<skill name="${skill.name}">
<description>${skill.description}</description>
${skill.instructions}
</skill>

The skill's reference files (paths relative to the skill root) can be read with the \`${READ_SKILL_REFERENCE_TOOL}\` tool:
${skill.references.map((ref) => `- ${ref}`).join("\n")}

Environment:
- The Google Maps Route Optimization MCP server (\`routeoptimization\`) IS installed. Its tools are available to you as functions: ${mcpToolNames.join(", ")}.
- The Google Maps Experience Agent Tools MCP server (\`resolve_names\`) is NOT installed. Use latitude/longitude coordinates for locations.
- The GCP project ID (the \`x-goog-user-project\` configured for the Route Optimization MCP server) is \`${projectId}\`. Use \`parent: "projects/${projectId}"\`.
- You have no file system access. Instead of saving the OptimizeToursRequest to a file, the app captures the requests you send to \`optimize_tours\` and shows them to the user.
- The user may attach the scenario currently open in the app's planner as an OptimizeToursRequest JSON.
- Respond in Markdown.`;
}

function summarizeMcpResult(result: McpCallToolResult): { isError: boolean; output: unknown } {
  const isError = Boolean(result.isError);
  if (result.structuredContent !== undefined) {
    return { isError, output: result.structuredContent };
  }

  const content = Array.isArray(result.content) ? result.content : [];
  const text = content
    .map((item) => (item.type === "text" ? item.text : JSON.stringify(item)))
    .join("\n");
  try {
    return { isError, output: JSON.parse(text) };
  } catch {
    return { isError, output: text };
  }
}

async function executeFunctionCall(
  call: FunctionCall,
  mcpClient: Client,
  mcpToolNames: Set<string>
): Promise<AgentToolCall> {
  const name = call.name ?? "";
  const args = call.args ?? {};

  try {
    if (name === READ_SKILL_REFERENCE_TOOL) {
      const result = await readSkillReference(String(args.reference ?? ""));
      return { name, args, isError: false, result };
    }

    if (!mcpToolNames.has(name)) {
      return { name, args, isError: true, result: `Unknown tool: ${name}` };
    }

    const { isError, output } = summarizeMcpResult(await mcpClient.callTool({ name, arguments: args }));
    return { name, args, isError, result: output };
  } catch (err) {
    return { name, args, isError: true, result: err instanceof Error ? err.message : String(err) };
  }
}

function extractArtifacts(toolCalls: AgentToolCall[]): Pick<AgentChatResult, "scenario" | "solution"> {
  let scenario: Record<string, unknown> | undefined;
  let solution: unknown;

  for (const call of toolCalls) {
    if (call.name === "optimize_tours" || call.name === "optimize_tours_long_running") {
      scenario = { ...call.args };
      delete scenario.parent;
      delete scenario.solvingMode;
    }
    if (call.isError) {
      continue;
    }
    if (call.name === "optimize_tours" && call.args.solvingMode !== "VALIDATE_ONLY") {
      solution = call.result;
    }
    const operation = call.result as { done?: boolean; response?: unknown } | undefined;
    if (call.name === "get_operation" && operation?.done && operation.response) {
      solution = operation.response;
    }
  }

  return { scenario, solution };
}

function buildUserMessage(message: string, scenario?: unknown): string {
  if (!scenario) {
    return message;
  }
  return `${message}\n\nCurrent planner scenario (OptimizeToursRequest):\n\`\`\`json\n${JSON.stringify(scenario)}\n\`\`\``;
}

/**
 * Runs one chat turn through a Gemini agent equipped with the route-optimization-api skill
 * and the Route Optimization MCP server tools. `history` is the value returned by the previous turn.
 */
export async function chatWithRouteOptimizationAgent(
  message: string,
  history: Content[] = [],
  scenario?: unknown
): Promise<AgentChatResult> {
  const projectId = process.env.PROJECT_ID?.trim();
  if (!projectId) {
    throw new Error("Missing required environment variable: PROJECT_ID");
  }

  const model = process.env.AGENT_MODEL?.trim() || DEFAULT_MODEL;
  const ai = getGenAI(projectId);
  const skill = await loadRouteOptimizationSkill();
  const mcpClient = await connectRouteOptimizationMcpClient();

  try {
    const mcpTools = await listAllMcpTools(mcpClient);
    const mcpToolNames = new Set(mcpTools.map((tool) => tool.name));

    const functionDeclarations: FunctionDeclaration[] = [
      ...mcpTools.map(toFunctionDeclaration),
      {
        name: READ_SKILL_REFERENCE_TOOL,
        description: `Reads a reference file of the ${skill.name} skill.`,
        parametersJsonSchema: {
          type: "object",
          properties: {
            reference: {
              type: "string",
              enum: skill.references,
              description: "Path of the reference file, relative to the skill root.",
            },
          },
          required: ["reference"],
        },
      },
    ];

    const config = {
      systemInstruction: buildSystemInstruction(skill, projectId, [...mcpToolNames]),
      tools: [{ functionDeclarations }],
    };
    const contents: Content[] = [
      ...history,
      { role: "user", parts: [{ text: buildUserMessage(message, scenario) }] },
    ];
    const toolCalls: AgentToolCall[] = [];

    for (let turn = 0, maxTurns = getMaxTurns(); turn < maxTurns; turn++) {
      const response = await ai.models.generateContent({ model, contents, config });
      const candidate = response.candidates?.[0];
      if (!candidate?.content) {
        throw new Error(
          `Model returned no content (finishReason: ${candidate?.finishReason ?? "unknown"}, ` +
            `blockReason: ${response.promptFeedback?.blockReason ?? "none"})`
        );
      }
      // Keep the full model turn (including thought signatures) in the history
      contents.push(candidate.content);

      const functionCalls = response.functionCalls ?? [];
      if (!functionCalls.length) {
        return {
          message: response.text ?? "",
          history: contents,
          toolCalls,
          ...extractArtifacts(toolCalls),
        };
      }

      const responseParts: Part[] = [];
      for (const call of functionCalls) {
        const toolCall = await executeFunctionCall(call, mcpClient, mcpToolNames);
        log.logger.debug({ tool: toolCall.name, isError: toolCall.isError }, "Agent tool call");
        toolCalls.push(toolCall);
        responseParts.push({
          functionResponse: {
            id: call.id,
            name: toolCall.name,
            response: toolCall.isError ? { error: toolCall.result } : { output: toolCall.result },
          },
        });
      }
      contents.push({ role: "user", parts: responseParts });
    }

    throw new Error(`Agent did not finish within ${getMaxTurns()} turns`);
  } finally {
    await mcpClient.close().catch((err) => log.logger.warn(err, "Failed to close MCP client"));
  }
}
