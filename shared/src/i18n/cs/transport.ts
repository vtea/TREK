import type { TranslationStrings } from '../types';

const transport: TranslationStrings = {
  'transport.addTransport': 'Přidat dopravu',
  'transport.modalTitle.create': 'Přidat dopravu',
  'transport.modalTitle.edit': 'Upravit dopravu',
  'transport.title': 'Doprava',
  'transport.addManual': 'Doprava',
  'transport.airportCodeUnresolved': 'Could not resolve airport code "{code}". Use search_airports to find a valid IATA code, or supply lat/lng directly.',
  'transport.endpointMissingCoordinates': 'Endpoint "{name}" is missing coordinates. For flights set "code" to the IATA airport code; for other transport types supply lat/lng.',
};
export default transport;
