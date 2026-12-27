import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ChatWorkspace } from '@/components/chat/chat-workspace';
import {
  listConversationsRequest,
  openTripChatRequest,
} from '@/lib/chat-api';
import { getCurrentUser } from '@/lib/current-user';
import { executeWithAuth } from '@/lib/session';

export const metadata: Metadata = {
  title: 'Messages',
};

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ tripId?: string; conversationId?: string }>;
}): Promise<React.ReactElement> {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/sign-in');
  }

  const params = await searchParams;
  let initialConversationId = params.conversationId ?? null;

  if (params.tripId) {
    try {
      const tripConv = await executeWithAuth((token) =>
        openTripChatRequest(token, params.tripId as string),
      );
      initialConversationId = tripConv.id;
    } catch {
      // User may not be a member of that trip; just show inbox
    }
  }

  let initialConversations = [] as Awaited<
    ReturnType<typeof listConversationsRequest>
  >;
  try {
    initialConversations = await executeWithAuth((token) =>
      listConversationsRequest(token),
    );
  } catch {
    initialConversations = [];
  }

  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-4">
        <h1 className="text-2xl font-bold tracking-tight">Messages</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Real-time direct messages and trip group chats with fellow travelers.
        </p>
      </header>
      <ChatWorkspace
        currentUserId={user.id}
        initialConversations={initialConversations}
        initialConversationId={initialConversationId}
      />
    </div>
  );
}
