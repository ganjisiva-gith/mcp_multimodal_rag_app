import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { BlobServiceClient } from "@azure/storage-blob";
import * as dotenv from "dotenv";

dotenv.config();

const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
if (!connectionString) {
  throw new Error("AZURE_STORAGE_CONNECTION_STRING is required");
}

const blobServiceClient = BlobServiceClient.fromConnectionString(connectionString);

const server = new Server(
  {
    name: "azure-blob-mcp-server",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "list_blobs",
        description: "List all files (text, markdown, images) in a specific container.",
        inputSchema: {
          type: "object",
          properties: {
            containerName: { type: "string" },
          },
          required: ["containerName"],
        },
      },
      {
        name: "get_blob_content",
        description: "Retrieve the text content or a temporary SAS URL for an image blob.",
        inputSchema: {
          type: "object",
          properties: {
            containerName: { type: "string" },
            blobName: { type: "string" },
          },
          required: ["containerName", "blobName"],
        },
      },
    ],
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === "list_blobs") {
    const containerName = args?.containerName as string;
    const containerClient = blobServiceClient.getContainerClient(containerName);
    const blobs = [];
    
    for await (const blob of containerClient.listBlobsFlat()) {
      blobs.push({ name: blob.name, contentType: blob.properties.contentType });
    }
    
    return {
      content: [{ type: "text", text: JSON.stringify(blobs, null, 2) }],
    };
  }

  if (name === "get_blob_content") {
    const containerName = args?.containerName as string;
    const blobName = args?.blobName as string;
    const containerClient = blobServiceClient.getContainerClient(containerName);
    const blobClient = containerClient.getBlobClient(blobName);
    
    const properties = await blobClient.getProperties();
    const contentType = properties.contentType || "";

    if (contentType.startsWith("image/")) {
      const sasUrl = await blobClient.generateSasUrl({
        permissions: "r",
        expiresOn: new Date(new Date().valueOf() + 3600 * 1000),
      });
      return {
        content: [{ type: "text", text: `IMAGE_URL: ${sasUrl}` }],
      };
    }

    const downloadBlockBlobResponse = await blobClient.download(0);
    const downloaded = await streamToBuffer(downloadBlockBlobResponse.readableStreamBody);
    return {
      content: [{ type: "text", text: downloaded.toString() }],
    };
  }

  throw new Error(`Tool not found: ${name}`);
});

async function streamToBuffer(readableStream: any): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    readableStream.on("data", (data: any) => chunks.push(Buffer.isBuffer(data) ? data : Buffer.from(data)));
    readableStream.on("end", () => resolve(Buffer.concat(chunks)));
    readableStream.on("error", reject);
  });
}

const transport = new StdioServerTransport();
await server.connect(transport);
