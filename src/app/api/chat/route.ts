import type { Message } from "ai";
import {
  appendResponseMessages,
  createDataStream,
  generateId
} from "ai";
import { auth } from "~/server/auth/index";
import { upsertChat, generateChatTitle, appendStreamId, loadStreams, getMessagesByChatId } from "~/server/db/queries";
import { streamFromDeepSearch } from "~/server/deep-research";
import type { OurMessageAnnotation } from "~/server/system-context";
import { getUserLocation } from "~/utils/location";
import { createResumableStreamContext } from "resumable-stream";
import { after } from "next/server";

const LOCAL_USER_ID = "local-dev-user";

const streamContext = createResumableStreamContext({
  waitUntil: after,
});

export const maxDuration = 60;

async function getSessionUser() {
  try {
    const session = await auth();
    if (session?.user) return session.user;
  } catch { /* auth not configured */ }
  return { id: LOCAL_USER_ID, name: "Local User" };
}

export async function GET(request: Request) {
  const user = await getSessionUser();

  const { searchParams } = new URL(request.url);
  const chatId = searchParams.get('chatId');

  if (!chatId) {
    return new Response('chatId is required', { status: 400 });
  }

  const streamIds = await loadStreams(chatId);

  if (!streamIds.length) {
    return new Response('No streams found', { status: 404 });
  }

  const recentStreamId = streamIds.at(-1);

  if (!recentStreamId) {
    return new Response('No recent stream found', { status: 404 });
  }

  const emptyDataStream = createDataStream({
    execute: () => {},
  });

  const stream = await streamContext.resumableStream(
    recentStreamId,
    () => emptyDataStream,
  );

  if (stream) {
    return new Response(stream, { status: 200 });
  }

  const messages = await getMessagesByChatId({ id: chatId });
  const mostRecentMessage = messages.at(-1);

  if (!mostRecentMessage || mostRecentMessage.role !== 'assistant') {
    return new Response(emptyDataStream, { status: 200 });
  }

  const streamWithMessage = createDataStream({
    execute: buffer => {
      buffer.writeData({
        type: 'append-message',
        message: JSON.stringify(mostRecentMessage),
      });
    },
  });

  return new Response(streamWithMessage, { status: 200 });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  const userId = user.id;

  // Get user's location
  const userLocation = getUserLocation(request);

  const body = (await request.json()) as {
    messages: Array<Message>;
    chatId: string;
    isNewChat: boolean;
  };

  const { messages, chatId, isNewChat } = body;
  const streamId = generateId();

  const finalChatId = chatId;

  let titlePromise: Promise<string> | undefined;

  if (isNewChat) {
    titlePromise = generateChatTitle(messages);
  } else {
    titlePromise = Promise.resolve("");
  }

  const initialUpsertOptions: {
    userId: string;
    chatId: string;
    title?: string;
    messages: (Message & { annotations?: OurMessageAnnotation[] })[];
  } = {
    userId,
    chatId: finalChatId,
    messages: messages as (Message & { annotations?: OurMessageAnnotation[] })[],
  };

  if (isNewChat) {
    initialUpsertOptions.title = "Generating...";
  }

  await upsertChat(initialUpsertOptions);
  await appendStreamId({ chatId: finalChatId, streamId });

  // Build the data stream that will emit tokens
  const stream = createDataStream({
    execute: async (dataStream) => {
      if (isNewChat) {
        dataStream.writeData({
          type: "NEW_CHAT_CREATED",
          chatId: finalChatId,
        });
      }

      // Collect annotations in memory
      const annotations: OurMessageAnnotation[] = [];

      const writeMessageAnnotation = (
        annotation: OurMessageAnnotation,
      ) => {
        annotations.push(annotation);
        dataStream.writeMessageAnnotation(annotation);
      };

      const result = await streamFromDeepSearch({
        messages,
        writeMessageAnnotation,
        userLocation,
        onFinish: async ({ text: _text, finishReason: _finishReason, usage: _usage, response }) => {
          const responseMessages = response.messages;

          const updatedMessages = appendResponseMessages({
            messages,
            responseMessages,
          });

          const lastMessage = updatedMessages[updatedMessages.length - 1];
          if (lastMessage && annotations.length > 0) {
            (lastMessage as any).annotations = annotations;
          }

          const title = await titlePromise;

          const upsertOptions: {
            userId: string;
            chatId: string;
            title?: string;
            messages: (Message & { annotations?: OurMessageAnnotation[] })[];
          } = {
            userId,
            chatId: finalChatId,
            messages: updatedMessages as (Message & { annotations?: OurMessageAnnotation[] })[],
          };

          if (title && title !== "Generating...") {
            upsertOptions.title = title;
          }

          upsertChat(upsertOptions).catch((error) => {
            console.error("Failed to save chat to database:", error);
          });
        },
      });

      result.mergeIntoDataStream(dataStream);
    },
    onError: (e) => {
      console.error(e);

      if (e instanceof Error) {
        return e.message;
      }

      return "Oops, an error occured!";
    },
  });

  return new Response(
    await streamContext.resumableStream(streamId, () => stream),
  );
} 