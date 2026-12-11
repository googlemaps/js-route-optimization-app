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

import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import request from "supertest";

/* eslint-disable @typescript-eslint/no-explicit-any */
const mockGenerateContent = jest.fn<(params: any) => Promise<any>>();
const mockCallTool = jest.fn<(params: any) => Promise<any>>();
const mockClose = jest.fn<() => Promise<void>>();

jest.mock("@google/genai", () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: { generateContent: mockGenerateContent },
  })),
}));

jest.mock("../services/mcp-client", () => ({
  connectRouteOptimizationMcpClient: jest.fn(async () => ({
    listTools: async () => ({
      tools: [
        { name: "optimize_tours", description: "Optimize tours", inputSchema: { type: "object" } },
        { name: "optimize_tours_long_running", inputSchema: { type: "object" } },
        { name: "get_operation", inputSchema: { type: "object" } },
      ],
    }),
    callTool: mockCallTool,
    close: mockClose,
  })),
}));

import { app } from "../app";
import { TEST_PROMPT } from "../routes/agent";

function modelTurn(functionCalls?: { id: string; name: string; args: Record<string, unknown> }[], text?: string) {
  const parts = functionCalls ? functionCalls.map((functionCall) => ({ functionCall })) : [{ text }];
  return {
    candidates: [{ content: { role: "model", parts } }],
    functionCalls,
    text,
  };
}

describe("agent", () => {
  beforeEach(() => {
    mockGenerateContent.mockReset();
    mockCallTool.mockReset();
    mockClose.mockReset().mockResolvedValue();
  });

  test("runs the test prompt with skill and MCP tools, blocking billable solves", async () => {
    const model = { vehicles: [{}], shipments: [{}] };
    mockGenerateContent
      .mockResolvedValueOnce(
        modelTurn([
          { id: "1", name: "read_skill_reference", args: { reference: "references/vehicle_fleet.md" } },
          { id: "2", name: "optimize_tours", args: { solvingMode: "DEFAULT_SOLVE", model } },
        ])
      )
      .mockResolvedValueOnce(
        modelTurn([{ id: "3", name: "optimize_tours", args: { solvingMode: "VALIDATE_ONLY", model } }])
      )
      .mockResolvedValueOnce(modelTurn(undefined, "Validation succeeded."));
    mockCallTool.mockResolvedValue({ content: [{ type: "text", text: "{}" }] });

    const response = await request(app).get("/api/agent/test");

    expect(response.statusCode).toBe(200);
    expect(response.body.prompt).toBe(TEST_PROMPT);
    expect(response.body.response).toBe("Validation succeeded.");
    expect(response.body.toolCalls.map((call: any) => [call.name, call.isError])).toEqual([
      ["read_skill_reference", false],
      ["optimize_tours", true],
      ["optimize_tours", false],
    ]);
    expect(response.body.toolCalls[0].result).toContain("Vehicle");

    expect(mockCallTool).toHaveBeenCalledTimes(1);
    expect(mockCallTool.mock.calls[0][0].arguments.solvingMode).toBe("VALIDATE_ONLY");
    expect(mockClose).toHaveBeenCalledTimes(1);

    const firstRequest = mockGenerateContent.mock.calls[0][0];
    expect(firstRequest.contents[0].parts[0].text).toBe(TEST_PROMPT);
    expect(firstRequest.config.systemInstruction).toContain('<skill name="route-optimization-api">');
    expect(firstRequest.config.systemInstruction).toContain("projects/test-project-id-does-not-exist");
    expect(
      firstRequest.config.tools[0].functionDeclarations.map((declaration: any) => declaration.name)
    ).toEqual(["optimize_tours", "optimize_tours_long_running", "get_operation", "read_skill_reference"]);

    const finalRequest = mockGenerateContent.mock.calls[2][0];
    const blockedResponse = finalRequest.contents[2].parts[1].functionResponse;
    expect(blockedResponse.id).toBe("2");
    expect(blockedResponse.response.error).toContain("billable");
  });

  test("responds with an error when the model call fails", async () => {
    mockGenerateContent.mockRejectedValue(new Error("model unavailable"));

    const response = await request(app).get("/api/agent/test");

    expect(response.statusCode).toBe(500);
    expect(response.body.error).toBe("model unavailable");
    expect(mockClose).toHaveBeenCalledTimes(1);
  });
});
