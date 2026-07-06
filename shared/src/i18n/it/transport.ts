import type { TranslationStrings } from '../types';

const transport: TranslationStrings = {
  'transport.addTransport': 'Aggiungi trasporto',
  'transport.modalTitle.create': 'Aggiungi trasporto',
  'transport.modalTitle.edit': 'Modifica trasporto',
  'transport.title': 'Trasporti',
  'transport.addManual': 'Trasporto',
  'transport.airportCodeUnresolved': 'Could not resolve airport code "{code}". Use search_airports to find a valid IATA code, or supply lat/lng directly.',
  'transport.endpointMissingCoordinates': 'Endpoint "{name}" is missing coordinates. For flights set "code" to the IATA airport code; for other transport types supply lat/lng.',
};
export default transport;
