# OpenAI API

The OpenAI API provider lists models available to your OpenAI API project and streams replies directly from the API. It can read and edit project files and run terminal commands under the thread's [permission mode](./permission-modes.md).

1. Open **Settings → Providers → Add provider → OpenAI API** on the environment you want to use.
2. Enter your project API key or leave the field blank to use `OPENAI_API_KEY` on that environment's host.
3. Save the provider and select a model from it in the chat composer.

Open the model picker to select **Thinking effort** on models that support it. **Default** uses the model's API default. Review which environment is selected when adding a key or starting a chat from a remote client.

W2 Code saves the results after each round of project tool calls and continues without a fixed round limit. Use **Stop** to interrupt a running task. If an older conversation paused at the previous limit, choose **Continue execution** to resume it.
