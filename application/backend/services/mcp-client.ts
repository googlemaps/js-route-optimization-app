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

import {
  Client,
  StreamableHTTPClientTransport,
  type StreamableHTTPClientTransportOptions,
} from "@modelcontextprotocol/client";
import { GoogleAuth } from "google-auth-library";

const routeOptimizationAuth = new GoogleAuth({
  scopes: ["https://www.googleapis.com/auth/cloud-platform"],
});

export async function connectMcpClient(
  endpoint: URL,
  options?: StreamableHTTPClientTransportOptions
): Promise<Client> {
  const client = new Client({ name: "fleetrouting-app-backend", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(endpoint, options));
  return client;
}

export async function connectRouteOptimizationMcpClient(): Promise<Client> {
  const projectId = process.env.PROJECT_ID?.trim();
  if (!projectId) {
    throw new Error("Missing required environment variable: PROJECT_ID");
  }

  return connectMcpClient(new URL("https://routeoptimization.googleapis.com/mcp"), {
    authProvider: {
      token: async () => {
        const token = await routeOptimizationAuth.getAccessToken();
        if (!token) {
          throw new Error("Application Default Credentials did not return an access token");
        }
        return token;
      },
    },
    requestInit: {
      headers: { "x-goog-user-project": projectId },
    },
  });
}
