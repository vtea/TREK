import type { TranslationStrings } from '../types';

const transport: TranslationStrings = {
  'transport.addTransport': 'Ajouter un transport',
  'transport.modalTitle.create': 'Ajouter un transport',
  'transport.modalTitle.edit': 'Modifier le transport',
  'transport.title': 'Transports',
  'transport.addManual': 'Transport',
  'transport.airportCodeUnresolved': 'Could not resolve airport code "{code}". Use search_airports to find a valid IATA code, or supply lat/lng directly.',
  'transport.endpointMissingCoordinates': 'Endpoint "{name}" is missing coordinates. For flights set "code" to the IATA airport code; for other transport types supply lat/lng.',
};
export default transport;
