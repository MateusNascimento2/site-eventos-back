const { Guest } = require('../../domain/entities/Guest');
const { GuestRepository } = require('../../domain/repositories/GuestRepository');

const COLECAO = 'events';
const SUBCOLECAO = 'guests';

// Convidados antigos tinham e-mail e confirmed (true ou false), sem status
function paraConvidado(doc) {
  const { email, confirmed, ...dados } = doc.data();
  void email;
  if (dados.status === undefined && typeof confirmed === 'boolean') {
    dados.status = confirmed ? 'confirmado' : 'recusado';
    dados.origin = 'convite';
    dados.respondedAt = dados.createdAt;
  }
  return new Guest({ id: doc.id, ...dados });
}

class FirestoreGuestRepository extends GuestRepository {
  constructor(db) {
    super();
    this.db = db;
  }

  guests(eventId) {
    return this.db.collection(COLECAO).doc(eventId).collection(SUBCOLECAO);
  }

  async add(eventId, guest) {
    const ref = this.guests(eventId).doc();
    await ref.create(guest.toPlain());
    return new Guest({ ...guest, id: ref.id });
  }

  async findById(eventId, guestId) {
    const doc = await this.guests(eventId).doc(guestId).get();
    return doc.exists ? paraConvidado(doc) : null;
  }

  async findByCode(eventId, code) {
    return this.findByCampo(eventId, 'code', code);
  }

  async findByNameKey(eventId, nameKey) {
    return this.findByCampo(eventId, 'nameKey', nameKey);
  }

  async findByCampo(eventId, campo, valor) {
    const snapshot = await this.guests(eventId).where(campo, '==', valor).limit(1).get();
    return snapshot.empty ? null : paraConvidado(snapshot.docs[0]);
  }

  async update(eventId, guestId, dados) {
    await this.guests(eventId).doc(guestId).update(dados);
    return this.findById(eventId, guestId);
  }

  async delete(eventId, guestId) {
    await this.guests(eventId).doc(guestId).delete();
  }

  async listByEvent(eventId) {
    const snapshot = await this.guests(eventId).get();
    return snapshot.docs.map(paraConvidado).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
}

module.exports = { FirestoreGuestRepository };
