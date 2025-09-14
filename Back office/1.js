import { Embeddings } from "deepinfra";

const DEEPINFRA_API_KEY = "xFd1ErCXHkGC5cQ1XAvNgvgoOYtxXMOV";
const MODEL = "Qwen/Qwen3-Embedding-8B";

const main = async () => {
  const client = new Embeddings(MODEL, DEEPINFRA_API_KEY);
  const body = {
    inputs: [
      "What is the capital of France?",
      "What is the capital of Germany?",
      "What is the capital of Italy?",
    ],
  };
  const output = await client.generate(body);
  console.log(output.embeddings[0]);
};

main();
