-- What Atoll adds around each AI agent's instructions, as an administrator changed it on the agent's page,
-- kept by the Workspace (scope "workspace" in src/migrations.ts): a template whose placeholders Atoll
-- fills in each time the agent is asked (`promptAround` in @atoll/protocol/prompts), or null for Atoll's
-- own, which changes as Atoll does. What Atoll adds around @atoll's is in the account's settings.
ALTER TABLE agents ADD COLUMN prompt_template TEXT;
