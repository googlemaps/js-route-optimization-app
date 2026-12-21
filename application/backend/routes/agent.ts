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

import express, { Response, Request } from "express";
export const router = express.Router();

import { log } from "../logging";
import { chatWithRouteOptimizationAgent, countUserMessages, getAgentLimits, withoutPolylines } from "../services/agent";

function isObject(value: unknown): boolean {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

router.post("/chat", async (req: Request, res: Response) => {
  const { message, history, scenario, solution } = req.body ?? {};
  const { maxMessageLength, maxConversationMessages, maxScenarioLength, maxSolutionLength } = getAgentLimits();

  if (typeof message !== "string" || !message.trim()) {
    res.status(400).send({ error: "Missing required field: message" });
    return;
  }
  if (message.length > maxMessageLength) {
    res.status(400).send({ error: `Message is too long (maximum ${maxMessageLength} characters)` });
    return;
  }
  if (history !== undefined && !Array.isArray(history)) {
    res.status(400).send({ error: "history must be an array" });
    return;
  }
  if (history && countUserMessages(history) >= maxConversationMessages) {
    res.status(400).send({
      error: `This conversation reached the limit of ${maxConversationMessages} messages. Start a new chat.`,
    });
    return;
  }
  if (scenario !== undefined && !isObject(scenario)) {
    res.status(400).send({ error: "scenario must be an object" });
    return;
  }
  if (scenario !== undefined && JSON.stringify(scenario).length > maxScenarioLength) {
    res.status(400).send({ error: `Scenario is larger than the maximum allowed ${maxScenarioLength} characters` });
    return;
  }
  if (solution !== undefined && !isObject(solution)) {
    res.status(400).send({ error: "solution must be an object" });
    return;
  }
  if (solution !== undefined && JSON.stringify(withoutPolylines(solution)).length > maxSolutionLength) {
    res.status(400).send({ error: `Solution is larger than the maximum allowed ${maxSolutionLength} characters` });
    return;
  }

  const controller = new AbortController();
  res.on("close", () => {
    if (!res.writableFinished) {
      controller.abort();
    }
  });

  res.status(200).set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    // compression() buffers output until flushed
    res.flush();
  };

  try {
    const result = await chatWithRouteOptimizationAgent(message, history, { scenario, solution }, {
      signal: controller.signal,
      onEvent: ({ type, ...data }) => sendEvent(type, data),
    });
    sendEvent("done", result);
  } catch (error) {
    if (controller.signal.aborted) {
      log.logger.info("Agent chat aborted by client");
    } else {
      log.logger.error(error);
      sendEvent("error", { error: error instanceof Error ? error.message : String(error) });
    }
  } finally {
    res.end();
  }
});
