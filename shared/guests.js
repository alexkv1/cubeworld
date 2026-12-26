// Players who started without an account are called Guest-123456. No account can have
// such a name (accounts only use letters, numbers and _), so the name alone tells.
//
// A guest's name goes away once they make an account. So nothing in the world may
// belong to a guest: no locks, no machines, no guild. And because anyone can become
// a guest in a second, guests can't hand anything to other players either.
export const isGuest = (name) => /^guest-\d{6}$/i.test(name || '');
