// A small local CW vocabulary, not natural-language recognition. Station details
// are fictional, reproducible per caller, and never part of the activity packet.
export const topics = {
  NAME: 'name',
  QTH: 'location',
  WX: 'weather',
  PWR: 'power',
  ANT: 'antenna',
};
export type Topic = keyof typeof topics;
export const requests = Object.keys(topics) as Topic[];
export function station(caller: string): Record<Topic, string> {
  let id = 0;
  for (const ch of caller) id = (Math.imul(id, 31) + ch.charCodeAt(0)) >>> 0;
  function pick(values: string[]) {
    const value = values[id % values.length];
    id = Math.floor(id / values.length);
    return value;
  }
  return {
    NAME: pick(['KAI', 'RIA', 'BOB', 'JO', 'ANA', 'SAM', 'YUI', 'MAX']),
    QTH: pick(['HILLTOP', 'PORT', 'FARM', 'COAST', 'PARK', 'ISLAND']),
    WX: pick(['SUNNY', 'RAIN', 'CLOUDY', 'CLEAR', 'WINDY']),
    PWR: pick(['5W', '10W', '25W', '50W', '100W']),
    ANT: pick(['DIPOLE', 'YAGI', 'LOOP', 'VERTICAL']),
  };
}
export type Detail = { topic: Topic; value: string };
export type Turn = {
  outgoing: string;
  incoming: string;
  detail?: Detail;
  given?: Detail;
  close?: boolean;
};
export function radioTurn(
  input: string,
  caller: string,
  given: Partial<Record<Topic, string>>,
  previous?: Turn,
): Turn | null {
  const message = input.trim().toUpperCase().replace(/\s+/g, ' ').replace(/ K$/, '');
  if (message === 'AGN' || message === 'AGN?')
    return previous && !previous.close ? { ...previous, outgoing: 'AGN K' } : null;
  if (message === '73' || message === 'TNX 73')
    return {
      outgoing: 'TNX 73',
      incoming: `73 ${given.NAME ? given.NAME + ' ' : ''}DE ${caller}`,
      close: true,
    };
  const topic = requests.find((t) => message.replace(/ ?\?$/, '') === t);
  if (topic) {
    const value = station(caller)[topic];
    const ask = given[topic] ? '' : ` UR ${topic}?`;
    return {
      outgoing: `${topic}? K`,
      incoming: `${topic} ${value}${ask} K`,
      detail: { topic, value },
    };
  }
  const fields = /^(?:MY )?([A-Z]+) (?:IS )?([A-Z0-9]{1,10})$/.exec(message);
  const key = requests.find((t) => t === fields?.[1]);
  if (!key || !fields) return null;
  const value = fields[2];
  if (key === 'PWR' ? !/^\d{1,4}W$/.test(value) : !/[A-Z]/.test(value)) return null;
  return {
    outgoing: `${key} ${value} K`,
    incoming: `R TNX ${value} K`,
    given: { topic: key, value },
  };
}
