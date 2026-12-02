const { Guest } = require('../../src/domain/entities/Guest');
const { GuestRepository } = require('../../src/domain/repositories/GuestRepository');

// Repositório falso, só para os testes
class InMemoryGuestRepository extends GuestRepository {
  constructor() {
    super();
    this.guests = [];
    this.contador = 0;
  }

  async add(eventId, guest) {
    const salvo = new Guest({ ...guest, id: guest.id || `convidado-${++this.contador}` });
    this.guests.push({ eventId, guest: salvo });
    return salvo;
  }

  async findById(eventId, guestId) {
    const item = this.guests.find((g) => g.eventId === eventId && g.guest.id === guestId);
    return item ? item.guest : null;
  }

  async findByCode(eventId, code) {
    const item = this.guests.find((g) => g.eventId === eventId && g.guest.code === code);
    return item ? item.guest : null;
  }

  async findByNameKey(eventId, nameKey) {
    const item = this.guests.find((g) => g.eventId === eventId && g.guest.nameKey === nameKey);
    return item ? item.guest : null;
  }

  async update(eventId, guestId, dados) {
    const item = this.guests.find((g) => g.eventId === eventId && g.guest.id === guestId);
    item.guest = new Guest({ ...item.guest, ...dados });
    return item.guest;
  }

  async delete(eventId, guestId) {
    this.guests = this.guests.filter((g) => !(g.eventId === eventId && g.guest.id === guestId));
  }

  async listByEvent(eventId) {
    return this.guests.filter((g) => g.eventId === eventId).map((g) => g.guest);
  }
}

module.exports = { InMemoryGuestRepository };
