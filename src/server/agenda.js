import { q, tx } from './db';
import { makeAgenda } from './agenda-core';

export const { quote, slots, reserve, abandon, confirm, confirmRest, addManual, move, clientCancel, clientSlots, clientReschedule, slotsFor, clientInformPix, confirmPix } = makeAgenda({ q, tx });
