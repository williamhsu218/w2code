# Triage an issue

Let your own coding agent investigate a W2 Code problem—reading local logs/state, inspecting the source for your installed version, checking known issues, and helping draft a GitHub issue. The agent always asks before applying fixes or posting anything.

## In the app

Open the command palette (`Cmd/Ctrl+K`) and run **Triage an issue**. A no-project thread opens on the active machine with the triage playbook attached—pick any provider, describe the problem, and send.

## If the app will not open

Check the server status and log paths with `w2code service status`. Record the installed version, steps to reproduce, and relevant log excerpts. See [background service troubleshooting](./background-service.md#troubleshooting) for the next checks.
