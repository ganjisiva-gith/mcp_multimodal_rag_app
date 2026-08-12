import asyncio
import json
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from openai import OpenAI
import chromadb
import os
from dotenv import load_dotenv

load_dotenv()

openai_client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
chroma_client = chromadb.Client()
collection = chroma_client.get_or_create_collection(name="multimodal_rag")

server_params = StdioServerParameters(
    command="npx",
    args=["tsx", "../mcp-blob-server/src/server.ts"],
    env={"AZURE_STORAGE_CONNECTION_STRING": os.getenv("AZURE_STORAGE_CONNECTION_STRING")}
)

async def run_multimodal_rag():
    async with stdio_client(server_params) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            
            CONTAINER = os.getenv("AZURE_CONTAINER_NAME", "knowledge-base")
            print(f"🎒 Fetching documents from container: {CONTAINER}")

            list_result = await session.call_tool("list_blobs", arguments={"containerName": CONTAINER})
            blobs = json.loads(list_result.content[0].text)

            image_references = {}
            
            for blob in blobs:
                name = blob["name"]
                content_response = await session.call_tool(
                    "get_blob_content", 
                    arguments={"containerName": CONTAINER, "blobName": name}
                )
                raw_content = content_response.content[0].text
                
                if raw_content.startswith("IMAGE_URL:"):
                    image_references[name] = raw_content.replace("IMAGE_URL: ", "")
                    print(f"Indexed Image link: {name}")
                else:
                    collection.add(
                        documents=[raw_content],
                        metadatas=[{"source": name}],
                        ids=[name]
                    )
                    print(f"Indexed Text Document: {name}")
            
            print("✅ Vector database ingestion complete.")

            query = "What does the diagram in blueprint.png say about the network setup and matching server room logs?"
            print(f"\n🙋 User Query: {query}")
            
            results = collection.query(query_texts=[query], n_results=1)
            text_context = results['documents'][0] if results['documents'] else ""

            messages = [
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": f"Context from text files:\n{text_context}\n\nQuestion: {query}"}
                    ]
                }
            ]

            target_image_url = image_references.get("blueprint.png")
            if target_image_url:
                messages[0]["content"].append({
                    "type": "image_url",
                    "image_url": {"url": target_image_url}
                })

            response = openai_client.chat.completions.create(
                model="gpt-4o",
                messages=messages,
                max_tokens=500
            )

            print("\n🤖 Assistant Response:")
            print(response.choices.message.content)

if __name__ == "__main__":
    asyncio.run(run_multimodal_rag())
