import { z } from "zod";
import { generateObject } from "ai";
import { model } from "~/models";
import type { Message } from "ai";
import type { UserLocation } from "~/utils/location";

type SearchResult = {
  date: string;
  title: string;
  url: string;
  snippet: string;
  scrapedContent: string;
  summary: string;
};

type SearchHistoryEntry = {
  query: string;
  results: SearchResult[];
};

export interface ContinueAction {
  type: "continue";
}

export interface AnswerAction {
  type: "answer";
}

export type Action = z.infer<typeof actionSchema>;

export type OurMessageAnnotation =
  | {
      type: "NEW_ACTION";
      action: Action;
      queryPlan?: {
        plan: string;
        queries: string[];
      };
    }
  | {
      type: "SOURCES";
      sources: Array<{
        title: string;
        url: string;
        snippet: string;
        favicon?: string;
      }>;
    };

export const actionSchema = z.object({
  title: z
    .string()
    .describe(
      "The title of the action, to be displayed in the UI. Be extremely concise. 'Planning research strategy', 'Analyzing search results', 'Providing final answer'",
    ),
  reasoning: z
    .string()
    .describe("The reason you chose this step."),
  type: z
    .enum(["continue", "answer"])
    .describe(
      `The type of action to take.
      - 'continue': Continue researching by planning and executing search queries.
      - 'answer': Answer the user's question and complete the loop.`,
  ),
  feedback: z
    .string()
    .optional()
    .describe(
      "Optional feedback on the previous action, only applicable if type 'continue'. This can include reflections on what worked well or what could be improved.",
    ),
});

const toSearchResult = (
  result: SearchResult,
) =>
  [
    `### ${result.date} - ${result.title}`,
    result.url,
    result.snippet,
    `<summary>`,
    result.summary,
    `</summary>`,
  ].join("\n\n");

export class SystemContext {
  /**
   * The current step in the loop
   */
  private step = 0;

  /**
   * The history of all searches with their scraped content
   */
  private searchHistory: SearchHistoryEntry[] = [];

  /**
   * The conversation history for context
   */
  private conversationHistory: Message[];

  /**
   * The user's location information
   */
  private userLocation?: UserLocation;

  /**
   * The most recent evaluation feedback from getNextAction
   */
  private latestFeedback?: string;

  constructor(conversationHistory: Message[] = [], userLocation?: UserLocation) {
    this.conversationHistory = conversationHistory;
    this.userLocation = userLocation;
  }

  shouldStop() {
    return this.step >= 5;
  }

  incrementStep() {
    this.step++;
  }

  reportSearch(search: SearchHistoryEntry) {
    this.searchHistory.push(search);
  }

  getSearchHistory(): string {
    return this.searchHistory
      .map((search) =>
        [
          `## Query: "${search.query}"`,
          ...search.results.map(toSearchResult),
        ].join("\n\n"),
      )
      .join("\n\n");
  }

  getConversationHistory(): string {
    if (this.conversationHistory.length === 0) {
      return "";
    }

    return this.conversationHistory
      .map((message) => {
        const role = message.role === "user" ? "USER" : "ASSISTANT";
        return `${role}: ${message.content}`;
      })
      .join("\n\n");
  }

  getLocationContext(): string {
    if (!this.userLocation) {
      return "";
    }

    const locationParts = [];
    if (this.userLocation.city) locationParts.push(this.userLocation.city);
    if (this.userLocation.country) locationParts.push(this.userLocation.country);

    if (locationParts.length === 0) {
      return "";
    }

    return `USER LOCATION: ${locationParts.join(", ")}`;
  }

  setLatestFeedback(feedback: string) {
    this.latestFeedback = feedback;
  }

  getLatestFeedback(): string {
    if (!this.latestFeedback) {
      return "";
    }

    return `LATEST EVALUATION FEEDBACK:\n${this.latestFeedback}`;
  }
}

export const getNextAction = async (
  context: SystemContext,
  langfuseTraceId?: string,
) => {
  const result = await generateObject({
    model,
    schema: actionSchema,
    system: `You are a research query optimizer. Your task is to analyze search results against the original research goal and either decide to answer the question or to search for more information.

PROCESS:
1. Identify ALL information explicitly requested in the original research goal
2. Analyze what specific information has been successfully retrieved in the search results
3. Identify ALL information gaps between what was requested and what was found
4. For entity-specific gaps: Determine if we need targeted queries for each missing attribute of identified entities
5. For general knowledge gaps: Determine if we need focused queries to find the missing conceptual information

When choosing your next action, provide a concise title that describes what you're doing and detailed reasoning for why you chose this step.`,
    prompt: `
    You can perform two types of actions:
    1. CONTINUE: Continue researching by planning and executing search queries to gather more information
    2. ANSWER: Provide the final answer to the user's question and complete the process

    Based on the current context, determine the next action to take. If you have enough information to provide a comprehensive answer, choose 'answer'. If you need more information, choose 'continue'.

    For the title field, provide a very concise description of what you're doing (e.g., "Analyzing search results", "Identifying information gaps", "Providing final answer").

    For the reasoning field, provide detailed feedback that:
    - Lists what information has been successfully retrieved
    - Identifies specific gaps between what was requested and what was found
    - Explains what additional information is needed and why
    - If choosing 'continue', describes what types of queries would help fill these gaps
    - If choosing 'answer', confirms that all required information has been gathered

    Always use the current date and time as a reference point when answering questions.

    Here is the conversation history for context:

    ${context.getConversationHistory()}

    Here is the current context of your research:

    CURRENT DATE AND TIME: ${new Date().toISOString()}

    ${context.getLocationContext()}

    ${context.getSearchHistory()}
    `,
    experimental_telemetry: langfuseTraceId ? {
      isEnabled: true,
      functionId: "agent-next-action",
      metadata: {
        langfuseTraceId,
      },
    } : undefined,
  });

  return result.object;
}; 