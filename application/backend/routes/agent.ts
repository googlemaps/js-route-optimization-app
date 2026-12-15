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
import { chatWithRouteOptimizationAgent, countUserMessages, getAgentLimits } from "../services/agent";

router.post("/chat", async (req: Request, res: Response) => {
  const { message, history, scenario } = req.body ?? {};
  const { maxMessageLength, maxConversationMessages } = getAgentLimits();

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
  if (scenario !== undefined && (scenario === null || typeof scenario !== "object")) {
    res.status(400).send({ error: "scenario must be an object" });
    return;
  }

  try {
    res.status(200).send(await chatWithRouteOptimizationAgent(message, history, scenario));
  } catch (error) {
    log.logger.error(error);
    res.status(500).send({ error: error instanceof Error ? error.message : String(error) });
  }
});
