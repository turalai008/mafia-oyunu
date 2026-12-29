// Rolların tərifi və oyunçu sayına görə bölgüsü.
export const MAX_PLAYERS = 20;

export const ROLES = {
  don:       { team: 'mafia',  action: 'kill' },
  mafia:     { team: 'mafia',  action: 'kill' },
  detective: { team: 'town',   action: 'check' },
  doctor:    { team: 'town',   action: 'heal' },
  singer:    { team: 'town',   action: 'block' },
  bodyguard: { team: 'town',   action: 'guard' },
  kamikaze:  { team: 'town',   action: 'hunch' },
  citizen:   { team: 'town',   action: 'hunch' },
  maniac:    { team: 'maniac', action: 'slay' },
};

export const teamOf = (role) => ROLES[role]?.team;

// Aparıcının seçdiyi kart sayları. Qalan yerlər vətəndaşlarındır.
export const LIMITS = { mafia: 5, detective: 1, kamikaze: 2, don: 1, doctor: 1, singer: 1, bodyguard: 1, maniac: 1 };
export const DEFAULT_ROLES = { mafia: 2, detective: 1, kamikaze: 1, don: 0, doctor: 0, singer: 0, bodyguard: 0, maniac: 0 };

export function minPlayers(roles) {
  const sum = Object.values(roles).reduce((a, b) => a + b, 0);
  return Math.max(4, sum, (roles.mafia + roles.don) * 2 + 1 + roles.maniac);
}
export function buildDeck(n, roles = DEFAULT_ROLES) {
  const deck = Object.keys(LIMITS).flatMap((r) => Array(roles[r]).fill(r));
  while (deck.length < n) deck.push('citizen');
  return deck;
}
