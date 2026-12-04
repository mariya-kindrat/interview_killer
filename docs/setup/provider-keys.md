# Provider keys for the spike

What the provider spike (decision 0008) needs, where to get it, and where it goes. Keys go only in `.env.local` (git-ignored). Never paste them into chat, commits or code.

| Variable | Provider | Used for (spike item) |
|---|---|---|
| `OPENAI_API_KEY` | OpenAI | Live calls and hangup, gpt-realtime-2.1-mini vs GPT-Live-1.1 (2, 3) |
| `ANTHROPIC_API_KEY` | Anthropic | Structured feedback on Sonnet 5.5 and Opus 5.5 (5) |
| `AZURE_SPEECH_KEY` | Azure AI Speech | Pronunciation scoring, browser tokens, HD voices (1, 4) |
| `AZURE_SPEECH_REGION` | Azure AI Speech | Region of the Speech resource, preset to `eastus` |

## 1. OpenAI

1. Sign in at https://platform.openai.com.
2. **Settings > Billing:** buy prepaid credits (minimum purchase applies). Turn **auto recharge off**.
3. **Settings > Limits:** check that `gpt-realtime-2.1-mini` and `gpt-live-1.1` are listed for your account.
4. **API keys > Create new secret key:** name it `interview-killer-spike`, permissions **All**. Copy it once into `OPENAI_API_KEY`.

## 2. Anthropic

1. Sign in at https://platform.claude.com (the Claude Console).
2. **Billing:** buy prepaid credits. Turn **auto reload off**.
3. **API keys > Create key:** name it `interview-killer-spike`. Copy it into `ANTHROPIC_API_KEY`.

## 3. Azure AI Speech (S0)

1. Sign in at https://portal.azure.com.
2. **Create a resource > Speech** (Azure AI services):
   - Region: **East US** (HD voices and pronunciation assessment are both available there; see the [regions table](https://learn.microsoft.com/azure/ai-services/speech-service/regions)).
   - Pricing tier: **Standard S0** (F0 allows only one concurrent request).
   - Name: for example `interview-killer-speech`.
3. After it deploys, open the resource > **Keys and Endpoint**. Copy **KEY 1** into `AZURE_SPEECH_KEY` and **Location/Region** into `AZURE_SPEECH_REGION` (already `eastus`).
4. **Cost Management > Budgets:** add a monthly budget with an email alert to you (O3).

## Check

- `.env.local` has all four values; `git status` does not list it.
- Spike budget: under $5 in total.
- Later phases add more variables (Clerk, Neon, Vercel Blob, Sentry); each phase plan lists its own.
