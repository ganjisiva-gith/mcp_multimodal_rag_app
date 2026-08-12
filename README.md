# Multimodal RAG Application with Model Context Protocol (MCP)

This repository contains a full working workspace implementing a Multimodal Retrieval-Augmented Generation application. It uses an **MCP Server** to fetch elements from Azure Blob Storage and an **MCP Client** running ChromaDB and OpenAI GPT-4o.

## Project Structure
- `mcp-blob-server/`: Node.js/TypeScript server managing data tooling via standard inputs.
- `mcp-rag-client/`: Python pipeline parsing vector segments and coordinating multimodal vision schemas.

## Quickstart

### 1. Configure Environment
Create a `.env` file in the root of `mcp-rag-client/` with your credentials as specified in `.env.template`.

### 2. Setup Server
```bash
cd mcp-blob-server
npm install
npm run build
```

### 3. Setup Client
```bash
cd ../mcp-rag-client
pip install -r requirements.txt
python rag_client.py
```
