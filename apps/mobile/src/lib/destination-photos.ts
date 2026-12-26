const DESTINATION_IMAGES: Array<{ keywords: string[]; url: string }> = [
  {
    keywords: ['rome', 'roma', 'italy', 'colosseum', 'vatican'],
    url: 'https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['kyoto', 'japan', 'tokyo', 'osaka'],
    url: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['paris', 'france', 'eiffel', 'louvre'],
    url: 'https://images.unsplash.com/photo-1511739001486-6bfe10ce785f?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['amalfi', 'positano', 'capri', 'coast'],
    url: 'https://images.unsplash.com/photo-1533105079780-92b9be482077?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['lisbon', 'portugal', 'porto'],
    url: 'https://images.unsplash.com/photo-1513735492246-483525079686?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['bali', 'indonesia', 'ubud', 'beach'],
    url: 'https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['london', 'uk', 'england'],
    url: 'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['new york', 'nyc', 'manhattan'],
    url: 'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['barcelona', 'spain', 'madrid'],
    url: 'https://images.unsplash.com/photo-1583422409516-2895a77efded?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['swiss', 'alps', 'mountain', 'hiking', 'nature'],
    url: 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['food', 'ramen', 'cuisine', 'cafe'],
    url: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80',
  },
];

const DEFAULT_TRAVEL_IMAGE =
  'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=900&q=80';

export function getDestinationImage(...hints: Array<string | null | undefined>): string {
  const haystack = hints
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  for (const entry of DESTINATION_IMAGES) {
    if (entry.keywords.some((kw) => haystack.includes(kw))) {
      return entry.url;
    }
  }
  return DEFAULT_TRAVEL_IMAGE;
}

export function getUserDisplayName(
  user: { name?: string | null; email: string } | null,
): string {
  if (!user) return 'Traveler';
  if (user.name?.trim()) return user.name.trim();
  const prefix = user.email.split('@')[0] ?? 'Traveler';
  return prefix.charAt(0).toUpperCase() + prefix.slice(1);
}

export function getUserInitials(
  user: { name?: string | null; email: string } | null,
): string {
  const name = getUserDisplayName(user);
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}
