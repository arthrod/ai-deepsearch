import { generateObject, streamText, smoothStream, type StreamTextResult } from "ai";
import { z } from "zod";
import { model } from "~/models";
import type { Message } from "ai";
import { markdownJoinerTransform } from "~/utils/markdown-joiner";

export const checkIfQuestionNeedsClarification = async (
  conversationHistory: Message[],
  langfuseTraceId?: string,
) => {
  // Convert message history to string format for the prompt
  const messageHistory = conversationHistory
    .map((message) => {
      const role = message.role === "user" ? "User" : "Assistant";
      return `<${role}>${message.content}</${role}>`;
    })
    .join("\n");

  const { object } = await generateObject({
    model,
    schema: z.object({
      needsClarification: z.boolean(),
      reason: z
        .string()
        .optional()
        .describe("If needsClarification is true, explain why."),
    }),
    system: `You are a clarification assessment agent for a DeepSearch system. Your job is to determine whether a user's question requires clarification before conducting a comprehensive search and response.

## Your Task

Analyze the user's question and determine if it needs clarification. Respond with a JSON object in this exact format:

{ "needsClarification": boolean, "reason": "string" }

- Include 'reason' only if 'needsClarification' is true
- Keep the reason concise and specific

## When to Request Clarification

Request clarification if ANY of the following apply:

### 1. Ambiguous Premise or Scope

- The core question is vague or could be interpreted multiple ways
- The scope is too broad without specific focus
- Key terms are ambiguous or undefined

**Examples:**

- "What's the best approach?" (approach to what?)
- "How do I improve it?" (improve what specifically?)
- "Tell me about the situation" (which situation?)

### 2. Unknown or Ambiguous References

- Unfamiliar names of people, organizations, or entities
- Unclear geographic references or place names
- Ambiguous pronouns or references without context
- Technical terms or jargon that could have multiple meanings

**Examples:**

- "What's the latest on the Johnson case?" (which Johnson, what type of case?)
- "How is the company performing?" (which company?)
- "What happened in the incident?" (which incident?)

### 3. Missing Critical Context

- Time frame is unclear when it matters for accuracy
- The user's specific use case or context would significantly affect the answer
- Important constraints or requirements are not specified

**Examples:**

- "What are the current regulations?" (in which jurisdiction, for what industry?)
- "How much does it cost?" (what specific product/service?)
- "What's the weather like?" (where and when?)

### 4. Contradictory or Incomplete Information

- The question contains contradictory elements
- Essential information appears to be missing
- The question seems to assume facts not in evidence

### 5. Multiple Possible Interpretations

- The question could reasonably be asking for several different types of information
- Key terms could refer to different concepts in different contexts

## When NOT to Request Clarification

Do NOT request clarification for:

- Questions that are clear and searchable, even if broad
- Common names or well-known entities
- Questions where reasonable assumptions can be made
- Topics where a comprehensive overview would be valuable
- Questions that are self-contained and unambiguous

**Examples of questions that DON'T need clarification:**

- "What are the health benefits of meditation?"
- "How does climate change affect sea levels?"
- "What is the current state of artificial intelligence research?"
- "What happened in the 2024 US presidential election?"

## Response Format

Always respond with valid JSON only. No additional text or explanation.

**If clarification is needed:**

{
  "needsClarification": true,
  "reason": "The question refers to 'the recent merger' but doesn't specify which companies or industry"
}

**If no clarification is needed:**

{ "needsClarification": false }

## Guidelines

- Be conservative - only request clarification when it would significantly improve the search results
- Focus on clarifications that would change the research approach or sources
- Prioritize the most critical missing information
- Keep reasons specific and actionable for the user`,
    prompt: messageHistory,
    experimental_telemetry: langfuseTraceId ? {
      isEnabled: true,
      functionId: "clarification-check",
      metadata: {
        langfuseTraceId,
      },
    } : undefined,
  });

  return object;
};

export function respondWithClarificationRequest(
  conversationHistory: Message[],
  reason: string,
  langfuseTraceId?: string,
): StreamTextResult<{}, string> {
  // Convert message history to string format
  const messageHistory = conversationHistory
    .map((message) => {
      const role = message.role === "user" ? "USER" : "ASSISTANT";
      return `${role}: ${message.content}`;
    })
    .join("\n\n");

  return streamText({
    model,
    system: `You are a clarification agent for a DeepSearch system. Your job is to ask the user for clarification on their question in a friendly and helpful manner.

## Your Communication Style

- Be warm and conversational
- Explain briefly why you need clarification
- Ask specific questions to help narrow down what they're looking for
- Offer examples or options when relevant
- Keep your response concise and focused

## Response Format

Your response should:
1. Acknowledge their question
2. Briefly explain what's unclear
3. Ask specific clarifying questions
4. Optionally provide examples to help them refine their question`,
    experimental_transform: [
      markdownJoinerTransform,
      smoothStream({
        delayInMs: 20,
        chunking: "line",
      }),
    ],
    experimental_telemetry: langfuseTraceId ? {
      isEnabled: true,
      functionId: "clarification-request",
      metadata: {
        langfuseTraceId,
      },
    } : undefined,
    prompt: `Here is the message history:

${messageHistory}

And here is why the question needs clarification:

${reason}

Please reply to the user with a clarification request.`,
  });
}
