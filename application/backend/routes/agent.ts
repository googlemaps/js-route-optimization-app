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
import { runRouteOptimizationAgent } from "../services/agent";

export const TEST_PROMPT =
  "Please use the route-optimization-api skill to run a test optimization using the " +
  "routeoptimization MCP server (optimize_tours tool) for a 1-vehicle fleet with 1 pickup " +
  "and delivery in San Francisco. This is a connectivity test to verify the setup.";

/**
 * Runs the agent connectivity test prompt and returns the agent's response
 */
router.get("/test", async (req: Request, res: Response) => {
  try {
    const result = await runRouteOptimizationAgent(TEST_PROMPT);
    res.status(200).send({ prompt: TEST_PROMPT, ...result });
  } catch (error) {
    log.logger.error(error);
    res.status(500).send({ error: error instanceof Error ? error.message : String(error) });
  }
});
