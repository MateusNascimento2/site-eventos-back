class GetEventSummary {
  constructor({ guestRepository, getEvent }) {
    this.guestRepository = guestRepository;
    this.getEvent = getEvent;
  }

  async execute({ eventId, organizerId }) {
    await this.getEvent.execute({ eventId, organizerId });
    const guests = await this.guestRepository.listByEvent(eventId);

    const confirmados = guests.filter((g) => g.status === 'confirmado');
    const confirmed = confirmados.length;
    const declined = guests.filter((g) => g.status === 'recusado').length;
    const pending = guests.filter((g) => g.status === 'pendente').length;
    const companions = confirmados.filter((g) => g.plusOne).length;
    const invited = guests.length;

    return {
      invited,
      confirmed,
      declined,
      pending,
      companions,
      expectedPeople: confirmed + companions,
      responseRate: invited ? Math.round(((confirmed + declined) / invited) * 100) : 0,
    };
  }
}

module.exports = { GetEventSummary };
