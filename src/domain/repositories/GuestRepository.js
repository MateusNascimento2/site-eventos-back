class GuestRepository {
  // add(eventId, guest) -> Guest com id gerado
  async add() {
    throw new Error('GuestRepository.add não implementado');
  }

  // findById(eventId, guestId) -> Guest ou null
  async findById() {
    throw new Error('GuestRepository.findById não implementado');
  }

  // findByCode(eventId, code) -> Guest ou null
  async findByCode() {
    throw new Error('GuestRepository.findByCode não implementado');
  }

  // findByNameKey(eventId, nameKey) -> Guest ou null
  async findByNameKey() {
    throw new Error('GuestRepository.findByNameKey não implementado');
  }

  // update(eventId, guestId, dados) -> Guest
  async update() {
    throw new Error('GuestRepository.update não implementado');
  }

  // delete(eventId, guestId)
  async delete() {
    throw new Error('GuestRepository.delete não implementado');
  }

  // listByEvent(eventId) -> Guest[]
  async listByEvent() {
    throw new Error('GuestRepository.listByEvent não implementado');
  }
}

module.exports = { GuestRepository };
