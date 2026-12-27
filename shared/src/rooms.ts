/**
 * Cômodos do castelo (modo Jogador, opcional): antes de conversar, o jogador escolhe aonde ir e só fala
 * com quem estiver lá. Os cômodos são os do castelo de Ardross, onde o programa é gravado, e os arredores.
 */
export const ROOM_IDS = ['BREAKFAST_ROOM', 'LIBRARY', 'SECRET_ROOM', 'KITCHEN', 'BILLIARDS', 'DRAWING_ROOM', 'GARDENS', 'COURTYARD'] as const;
export type RoomId = (typeof ROOM_IDS)[number];

export interface CastleRoom {
  id: RoomId;
  name: string;
  /** Onde, numa frase: "na cozinha", "nos jardins". */
  at: string;
  /** Como o cômodo é (aparece no cartão da escolha). */
  description: string;
  /** Fica do lado de fora do castelo. */
  outdoor: boolean;
  /** No máximo quantas pessoas ficam ali ao mesmo tempo (a sala secreta é pequena). */
  capacity: number;
}

export const CASTLE_ROOMS: readonly CastleRoom[] = Object.freeze([
  {
    id: 'BREAKFAST_ROOM',
    at: 'no salão do café',
    name: 'Salão do café da manhã',
    description: 'A lareira acesa e os quadros antigos nas paredes, em volta da mesa comprida onde todos descobrem quem não voltou.',
    outdoor: false,
    capacity: 12,
  },
  {
    id: 'LIBRARY',
    at: 'na biblioteca',
    name: 'Biblioteca',
    description: 'Estantes até o teto e poltronas de couro: o canto das alianças e das conversas em voz baixa.',
    outdoor: false,
    capacity: 8,
  },
  {
    id: 'SECRET_ROOM',
    at: 'na sala secreta',
    name: 'Sala secreta da biblioteca',
    description: 'Escondida atrás de uma estante. Quem está aqui não quer ser ouvido.',
    outdoor: false,
    capacity: 3,
  },
  {
    id: 'KITCHEN',
    at: 'na cozinha',
    name: 'Cozinha',
    description: 'Chá, torradas e fofoca: o cômodo mais barulhento do castelo.',
    outdoor: false,
    capacity: 8,
  },
  {
    id: 'BILLIARDS',
    at: 'na sala de bilhar',
    name: 'Sala de bilhar',
    description: 'Papel de parede xadrez e tacos na parede. Bom lugar para uma conversa de um contra um.',
    outdoor: false,
    capacity: 5,
  },
  {
    id: 'DRAWING_ROOM',
    at: 'na sala de estar',
    name: 'Sala de estar',
    description: 'Sofás fundos, janelas altas e um piano: onde o grupo se espalha entre uma tensão e outra.',
    outdoor: false,
    capacity: 10,
  },
  {
    id: 'GARDENS',
    at: 'nos jardins',
    name: 'Jardins',
    description: 'Do lado de fora, entre as sebes e a vista das Highlands: ar livre para quem precisa pensar (ou fugir de alguém).',
    outdoor: true,
    capacity: 8,
  },
  {
    id: 'COURTYARD',
    at: 'no pátio da entrada',
    name: 'Pátio da entrada',
    description: 'Do lado de fora, na escadaria de pedra diante dos portões, onde as caminhadas a dois começam.',
    outdoor: true,
    capacity: 6,
  },
]);

export function castleRoom(id: RoomId): CastleRoom {
  return CASTLE_ROOMS.find((r) => r.id === id) ?? CASTLE_ROOMS[0];
}

export function isRoomId(value: unknown): value is RoomId {
  return typeof value === 'string' && (ROOM_IDS as readonly string[]).includes(value);
}
