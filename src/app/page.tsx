import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { ChatPage } from "./chat.tsx";
import { AuthButton } from "../components/auth-button.tsx";
import { getChats, getChat } from "~/server/db/queries";
import type { Message } from "ai";

const LOCAL_USER_ID = "local-dev-user";

async function getSessionUser() {
  try {
    const { auth } = await import("~/server/auth/index.ts");
    const session = await auth();
    if (session?.user) return { user: session.user, isAuthenticated: true };
  } catch { /* auth not configured */ }
  return { user: { id: LOCAL_USER_ID, name: "Local User", image: null }, isAuthenticated: true };
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const { id } = await searchParams;
  const { user, isAuthenticated } = await getSessionUser();
  const userName = user.name ?? "Local User";

  // Fetch chats for the sidebar
  const chats = isAuthenticated ? await getChats(user.id) : [];

  // Generate a stable chatId - use the URL id if provided, otherwise generate a new one
  const chatId = id || crypto.randomUUID();
  const isNewChat = !id;

  // Fetch the specific chat if an ID is provided
  let initialMessages: Message[] = [];
  if (id && isAuthenticated) {
    const chat = await getChat(id, user.id);
    if (chat) {
      initialMessages = chat.messages?.map((msg) => ({
        id: msg.id,
        role: msg.role as "user" | "assistant",
        parts: msg.parts as Message["parts"],
        annotations: msg.annotations as any,
        content: "",
      })) || [];
    }
  }

  return (
    <div className="flex h-screen bg-gray-950">
      {/* Sidebar */}
      <div className="flex w-64 flex-col border-r border-gray-700 bg-gray-900">
        <div className="p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-400">Your Chats</h2>
            <Link
              href="/"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-gray-800 text-gray-300 hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-400"
              title="New Chat"
            >
              <PlusIcon className="size-5" />
            </Link>
          </div>
        </div>
        <div className="-mt-1 flex-1 space-y-2 overflow-y-auto px-4 pt-1 scrollbar-thin scrollbar-track-gray-800 scrollbar-thumb-gray-600">
          {chats.length > 0 ? (
            chats.map((chat) => (
              <div key={chat.id} className="flex items-center gap-2">
                <Link
                  href={`/?id=${chat.id}`}
                  className={`flex-1 rounded-lg p-3 text-left text-sm text-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-400 ${chat.id === id
                    ? "bg-gray-700"
                    : "hover:bg-gray-750 bg-gray-800"
                    }`}
                >
                  {chat.title}
                </Link>
              </div>
            ))
          ) : (
            <p className="text-sm text-gray-500">
              No chats yet. Start a new conversation!
            </p>
          )}
        </div>
        <div className="p-4">
          <AuthButton
            isAuthenticated={isAuthenticated}
            userImage={user.image}
            userName={userName}
          />
        </div>
      </div>

      <ChatPage
        key={chatId}
        userName={userName}
        isAuthenticated={isAuthenticated}
        chatId={chatId}
        isNewChat={isNewChat}
        initialMessages={initialMessages}
      />
    </div>
  );
}
