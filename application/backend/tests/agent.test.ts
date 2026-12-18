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
import { chatWithRouteOptimizationAgent } from "../services/agent";

const PARENT = "projects/test-project-id-does-not-exist";
const MODEL = { vehicles: [{}], shipments: [{}] };
const SOLUTION = { routes: [{ vehicleIndex: 0 }] };

function modelTurn(functionCalls?: { id: string; name: string; args: Record<string, unknown> }[], text?: string) {
  const parts = functionCalls ? functionCalls.map((functionCall) => ({ functionCall })) : [{ text }];
  return {
    candidates: [{ content: { role: "model", parts } }],
    functionCalls,
    text,
  };
}

function parseEvents(text: string): { event: string; data: any }[] {
  return text
    .split("\n\n")
    .filter(Boolean)
    .map((block) => {
      const lines = block.split("\n");
      const event = lines.find((line) => line.startsWith("event: "))?.slice(7) ?? "";
      const data = lines.find((line) => line.startsWith("data: "))?.slice(6) ?? "null";
      return { event, data: JSON.parse(data) };
    });
}

function chat(body: object) {
  return request(app).post("/api/agent/chat").send(body);
}

describe("agent chat", () => {
  beforeEach(() => {
    mockGenerateContent.mockReset();
    mockCallTool.mockReset();
    mockClose.mockReset().mockResolvedValue();
  });

  test("streams tool progress, then solves after confirmation on the next turn", async () => {
    mockGenerateContent
      .mockResolvedValueOnce(
        modelTurn([
          { id: "1", name: "read_skill_reference", args: { reference: "references/vehicle_fleet.md" } },
          { id: "2", name: "optimize_tours", args: { parent: PARENT, solvingMode: "VALIDATE_ONLY", model: MODEL } },
        ])
      )
      .mockResolvedValueOnce(modelTurn(undefined, "Valid. Solving will incur charges, proceed?"));
    mockCallTool.mockResolvedValue({ content: [{ type: "text", text: "{}" }] });

    const first = await chat({ message: "Plan a test route" });

    expect(first.statusCode).toBe(200);
    expect(first.headers["content-type"]).toContain("text/event-stream");
    const firstEvents = parseEvents(first.text);
    expect(firstEvents.slice(0, 4)).toEqual([
      {
        event: "tool_start",
        data: { id: "1", name: "read_skill_reference", reference: "references/vehicle_fleet.md" },
      },
      { event: "tool_end", data: { id: "1", name: "read_skill_reference", isError: false } },
      { event: "tool_start", data: { id: "2", name: "optimize_tours", solvingMode: "VALIDATE_ONLY" } },
      { event: "tool_end", data: { id: "2", name: "optimize_tours", isError: false } },
    ]);
    const firstDone = firstEvents[4];
    expect(firstDone.event).toBe("done");
    expect(Object.keys(firstDone.data)).toEqual(["message", "history"]);
    expect(firstDone.data.message).toBe("Valid. Solving will incur charges, proceed?");
    expect(firstDone.data.history).toHaveLength(4);

    const firstRequest = mockGenerateContent.mock.calls[0][0];
    expect(firstRequest.config.systemInstruction).toContain('<skill name="route-optimization-api">');
    expect(firstRequest.config.systemInstruction).toContain(PARENT);
    expect(firstRequest.config.systemInstruction).toContain("I can only help with route optimization");
    expect(firstRequest.config.maxOutputTokens).toBe(16384);
    expect(
      firstRequest.config.tools[0].functionDeclarations.map((declaration: any) => declaration.name)
    ).toEqual([
      "optimize_tours",
      "optimize_tours_long_running",
      "get_operation",
      "update_scenario",
      "read_skill_reference",
    ]);

    mockGenerateContent
      .mockResolvedValueOnce(
        modelTurn([{ id: "3", name: "optimize_tours", args: { parent: PARENT, solvingMode: "DEFAULT_SOLVE", model: MODEL } }])
      )
      .mockResolvedValueOnce(modelTurn(undefined, "Solved."));
    mockCallTool.mockResolvedValue({ structuredContent: SOLUTION, content: [] });

    const second = await chat({ message: "Yes, proceed", history: firstDone.data.history });

    const secondEvents = parseEvents(second.text);
    expect(secondEvents.map(({ event }) => event)).toEqual(["tool_start", "tool_end", "done"]);
    expect(secondEvents[0].data.solvingMode).toBe("DEFAULT_SOLVE");
    expect(secondEvents[2].data.message).toBe("Solved.");
    expect(secondEvents[2].data.history).toHaveLength(8);
    expect(mockGenerateContent.mock.calls[2][0].contents.slice(0, 4)).toEqual(firstDone.data.history);
    expect(mockClose).toHaveBeenCalledTimes(2);
  });

  test("reports failed tool calls in the tool_end event", async () => {
    mockGenerateContent
      .mockResolvedValueOnce(modelTurn([{ id: "1", name: "optimize_tours", args: { model: MODEL } }]))
      .mockResolvedValueOnce(modelTurn(undefined, "The request is invalid."));
    mockCallTool.mockResolvedValue({ isError: true, content: [{ type: "text", text: "Missing parent" }] });

    const events = parseEvents((await chat({ message: "Solve" })).text);

    expect(events[1]).toEqual({
      event: "tool_end",
      data: { id: "1", name: "optimize_tours", isError: true, error: "Missing parent" },
    });
    expect(events[2].event).toBe("done");
  });

  test("provides the current scenario to the model in the system instruction", async () => {
    mockGenerateContent.mockResolvedValueOnce(modelTurn(undefined, "It has 1 vehicle."));

    const response = await chat({ message: "Describe my scenario", scenario: { model: MODEL } });

    expect(response.statusCode).toBe(200);
    const firstRequest = mockGenerateContent.mock.calls[0][0];
    expect(firstRequest.contents[0].parts[0].text).toBe("Describe my scenario");
    expect(firstRequest.config.systemInstruction).toContain(JSON.stringify({ model: MODEL }));
  });

  test("streams scenario updates and keeps them out of the returned history", async () => {
    const newScenario = { label: "demo", model: { vehicles: [{}, {}], shipments: [{}] } };
    mockGenerateContent
      .mockResolvedValueOnce(
        modelTurn([{ id: "1", name: "update_scenario", args: { ...newScenario, solvingMode: "DEFAULT_SOLVE" } }])
      )
      .mockResolvedValueOnce(modelTurn(undefined, "Scenario ready."));

    const events = parseEvents((await chat({ message: "Build a demo", scenario: { model: MODEL } })).text);

    expect(events.map(({ event }) => event)).toEqual(["tool_start", "scenario", "tool_end", "done"]);
    expect(events[1].data).toEqual({ scenario: newScenario });
    expect(mockCallTool).not.toHaveBeenCalled();

    const secondRequest = mockGenerateContent.mock.calls[1][0];
    expect(secondRequest.config.systemInstruction).toContain(JSON.stringify(newScenario));
    expect(secondRequest.contents[2].parts[0].functionResponse.response).toEqual({
      output: "Scenario updated (2 vehicles, 1 shipments).",
    });

    const history = events[3].data.history;
    expect(history[1].parts[0].functionCall.args).toEqual({ omitted: "Stored by the app as the current scenario." });
    expect(JSON.stringify(history)).not.toContain('"demo"');
  });

  test("reports an update_scenario call without a model as a tool error", async () => {
    mockGenerateContent
      .mockResolvedValueOnce(modelTurn([{ id: "1", name: "update_scenario", args: { label: "demo" } }]))
      .mockResolvedValueOnce(modelTurn(undefined, "Retrying."));

    const events = parseEvents((await chat({ message: "Build a demo" })).text);

    expect(events.map(({ event }) => event)).toEqual(["tool_start", "tool_end", "done"]);
    expect(events[1].data.isError).toBe(true);
  });

  test("responds bad request to a scenario that is not an object or is too large", async () => {
    const notObject = await chat({ message: "Hi", scenario: [MODEL] });
    expect(notObject.statusCode).toBe(400);
    expect(notObject.body.error).toBe("scenario must be an object");

    const tooLarge = await chat({ message: "Hi", scenario: { model: { label: "a".repeat(200000) } } });
    expect(tooLarge.statusCode).toBe(400);
    expect(tooLarge.body.error).toContain("Scenario is too large");
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });

  test("responds bad request to a missing message", async () => {
    const response = await chat({});

    expect(response.statusCode).toBe(400);
    expect(response.body.error).toBe("Missing required field: message");
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });

  test("responds bad request to a message that is too long", async () => {
    const response = await chat({ message: "a".repeat(4001) });

    expect(response.statusCode).toBe(400);
    expect(response.body.error).toContain("4000 characters");
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });

  test("responds bad request once the conversation reaches the message limit", async () => {
    process.env.AGENT_MAX_CONVERSATION_MESSAGES = "2";
    try {
      const history = [
        { role: "user", parts: [{ text: "Plan a route" }] },
        { role: "model", parts: [{ functionCall: { name: "optimize_tours", args: {} } }] },
        { role: "user", parts: [{ functionResponse: { name: "optimize_tours", response: {} } }] },
        { role: "model", parts: [{ text: "Valid." }] },
      ];

      mockGenerateContent.mockResolvedValueOnce(modelTurn(undefined, "Hello."));
      const allowed = await chat({ message: "Hi", history });
      expect(allowed.statusCode).toBe(200);

      history.push({ role: "user", parts: [{ text: "Solve it" }] }, { role: "model", parts: [{ text: "Done." }] });
      const rejected = await chat({ message: "Hi", history });
      expect(rejected.statusCode).toBe(400);
      expect(rejected.body.error).toContain("Start a new chat");
    } finally {
      delete process.env.AGENT_MAX_CONVERSATION_MESSAGES;
    }
  });

  test("streams an error event when the model hits the output token limit", async () => {
    mockGenerateContent.mockResolvedValue({
      candidates: [{ finishReason: "MAX_TOKENS", content: { role: "model", parts: [{ text: "Partial" }] } }],
      text: "Partial",
    });

    const events = parseEvents((await chat({ message: "Hi" })).text);

    expect(events).toHaveLength(1);
    expect(events[0].event).toBe("error");
    expect(events[0].data.error).toContain("output token limit");
  });

  test("streams an error event when the model call fails", async () => {
    mockGenerateContent.mockRejectedValue(new Error("model unavailable"));

    const response = await chat({ message: "Hi" });

    expect(response.statusCode).toBe(200);
    expect(parseEvents(response.text)).toEqual([{ event: "error", data: { error: "model unavailable" } }]);
    expect(mockClose).toHaveBeenCalledTimes(1);
  });

  test("stops before further tool and model calls once aborted", async () => {
    const controller = new AbortController();
    mockGenerateContent.mockResolvedValueOnce(
      modelTurn([
        { id: "1", name: "optimize_tours", args: { solvingMode: "VALIDATE_ONLY" } },
        { id: "2", name: "optimize_tours", args: { solvingMode: "DEFAULT_SOLVE" } },
      ])
    );
    mockCallTool.mockImplementation(async () => {
      controller.abort();
      return { content: [{ type: "text", text: "{}" }] };
    });

    await expect(
      chatWithRouteOptimizationAgent("Solve", [], undefined, { signal: controller.signal })
    ).rejects.toThrow();

    expect(mockCallTool).toHaveBeenCalledTimes(1);
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    expect(mockGenerateContent.mock.calls[0][0].config.abortSignal).toBe(controller.signal);
    expect(mockClose).toHaveBeenCalledTimes(1);
  });
});
