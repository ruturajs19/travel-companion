import type {
  ActivityInput,
  AuthTokens,
  ChatUser,
  ConversationSummary,
  DayInput,
  GenerateItineraryRequest,
  LikeStatus,
  LoginRequest,
  Message,
  PaginatedMessages,
  PaginatedPosts,
  Post,
  PostSummary,
  ReadReceiptPayload,
  RegisterRequest,
  Trip,
  TripSummary,
  UnreadCountResponse,
  UpdateActivityRequest,
  UpdateProfileRequest,
  UserProfile,
} from '@travel-companion/contracts';
import { apiFetch } from './api-client';

export interface AuthResponse {
  user: UserProfile;
  tokens: AuthTokens;
}

export const authApi = {
  login(input: LoginRequest): Promise<AuthResponse> {
    return apiFetch<AuthResponse>('/auth/login', {
      method: 'POST',
      body: input,
      auth: false,
    });
  },
  register(input: RegisterRequest): Promise<AuthResponse> {
    return apiFetch<AuthResponse>('/auth/register', {
      method: 'POST',
      body: input,
      auth: false,
    });
  },
  exchangeOAuthCode(code: string): Promise<AuthTokens> {
    return apiFetch<AuthTokens>(`/auth/exchange/${encodeURIComponent(code)}`, {
      auth: false,
    });
  },
  logout(refreshToken: string): Promise<void> {
    return apiFetch<void>('/auth/logout', {
      method: 'POST',
      body: { refreshToken },
      auth: false,
      skipRefresh: true,
    });
  },
};

export const usersApi = {
  getMe(): Promise<UserProfile> {
    return apiFetch<UserProfile>('/users/me');
  },
  updateMe(input: UpdateProfileRequest): Promise<UserProfile> {
    return apiFetch<UserProfile>('/users/me', {
      method: 'PATCH',
      body: input,
    });
  },
};

export const tripsApi = {
  list(): Promise<TripSummary[]> {
    return apiFetch<TripSummary[]>('/trips');
  },
  get(id: string): Promise<Trip> {
    return apiFetch<Trip>(`/trips/${id}`);
  },
  generate(input: GenerateItineraryRequest): Promise<Trip> {
    return apiFetch<Trip>('/trips/generate', {
      method: 'POST',
      body: input,
    });
  },
  remove(id: string): Promise<void> {
    return apiFetch<void>(`/trips/${id}`, {
      method: 'DELETE',
    });
  },
  remix(id: string): Promise<Trip> {
    return apiFetch<Trip>(`/trips/${id}/remix`, {
      method: 'POST',
    });
  },
  addDay(tripId: string, input: DayInput = {}): Promise<{ id: string }> {
    return apiFetch<{ id: string }>(`/trips/${tripId}/days`, {
      method: 'POST',
      body: input,
    });
  },
  deleteDay(dayId: string): Promise<void> {
    return apiFetch<void>(`/days/${dayId}`, {
      method: 'DELETE',
    });
  },
  refineDay(dayId: string, instruction: string): Promise<void> {
    return apiFetch<void>(`/days/${dayId}/refine`, {
      method: 'POST',
      body: { instruction },
    });
  },
  addActivity(dayId: string, input: ActivityInput): Promise<{ id: string }> {
    return apiFetch<{ id: string }>(`/days/${dayId}/activities`, {
      method: 'POST',
      body: input,
    });
  },
  updateActivity(
    activityId: string,
    input: UpdateActivityRequest,
  ): Promise<void> {
    return apiFetch<void>(`/activities/${activityId}`, {
      method: 'PATCH',
      body: input,
    });
  },
  deleteActivity(activityId: string): Promise<void> {
    return apiFetch<void>(`/activities/${activityId}`, {
      method: 'DELETE',
    });
  },
};

export const discoveryApi = {
  feed(params?: {
    tag?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedPosts> {
    const query = new URLSearchParams();
    if (params?.tag) query.set('tag', params.tag);
    if (params?.page) query.set('page', String(params.page));
    if (params?.pageSize) query.set('pageSize', String(params.pageSize));
    const qs = query.toString();
    return apiFetch<PaginatedPosts>(`/discover${qs ? `?${qs}` : ''}`, {
      auth: false,
    });
  },
  search(q: string, limit = 12): Promise<PostSummary[]> {
    const query = new URLSearchParams({ q, limit: String(limit) });
    return apiFetch<PostSummary[]>(`/discover/search?${query.toString()}`, {
      auth: false,
    });
  },
  getPostBySlug(slug: string): Promise<Post> {
    return apiFetch<Post>(`/posts/by-slug/${encodeURIComponent(slug)}`, {
      auth: false,
    });
  },
  getLikeStatus(postId: string): Promise<LikeStatus> {
    return apiFetch<LikeStatus>(`/posts/${postId}/like`);
  },
  toggleLike(postId: string): Promise<LikeStatus> {
    return apiFetch<LikeStatus>(`/posts/${postId}/like`, {
      method: 'POST',
    });
  },
};

export const postsApi = {
  listMine(): Promise<PostSummary[]> {
    return apiFetch<PostSummary[]>('/posts/mine');
  },
};

export const chatApi = {
  listConversations(): Promise<ConversationSummary[]> {
    return apiFetch<ConversationSummary[]>('/chat/conversations');
  },
  getConversation(id: string): Promise<ConversationSummary> {
    return apiFetch<ConversationSummary>(`/chat/conversations/${id}`);
  },
  openDirect(targetUserId: string): Promise<ConversationSummary> {
    return apiFetch<ConversationSummary>('/chat/conversations/direct', {
      method: 'POST',
      body: { targetUserId },
    });
  },
  openTrip(tripId: string): Promise<ConversationSummary> {
    return apiFetch<ConversationSummary>(`/chat/conversations/trip/${tripId}`, {
      method: 'POST',
    });
  },
  listMessages(
    conversationId: string,
    params?: { before?: string; limit?: number },
  ): Promise<PaginatedMessages> {
    const query = new URLSearchParams();
    if (params?.before) query.set('before', params.before);
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return apiFetch<PaginatedMessages>(
      `/chat/conversations/${conversationId}/messages${qs ? `?${qs}` : ''}`,
    );
  },
  sendMessage(conversationId: string, body: string): Promise<Message> {
    return apiFetch<Message>(`/chat/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: { body },
    });
  },
  markRead(
    conversationId: string,
    upToCreatedAt?: string,
  ): Promise<ReadReceiptPayload> {
    return apiFetch<ReadReceiptPayload>(
      `/chat/conversations/${conversationId}/read`,
      {
        method: 'POST',
        body: upToCreatedAt ? { upToCreatedAt } : {},
      },
    );
  },
  unreadCount(): Promise<UnreadCountResponse> {
    return apiFetch<UnreadCountResponse>('/chat/unread-count');
  },
  searchUsers(q: string): Promise<ChatUser[]> {
    const query = new URLSearchParams({ q });
    return apiFetch<ChatUser[]>(`/chat/users?${query.toString()}`);
  },
};
