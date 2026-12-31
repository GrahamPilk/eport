export const initials = (name) => name.split(/\s+/).filter((w) => !/^(the|a|an)$/i.test(w)).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
