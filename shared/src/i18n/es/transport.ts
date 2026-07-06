import type { TranslationStrings } from '../types';

const transport: TranslationStrings = {
  'transport.addTransport': 'Añadir transporte',
  'transport.modalTitle.create': 'Añadir transporte',
  'transport.modalTitle.edit': 'Editar transporte',
  'transport.title': 'Transportes',
  'transport.addManual': 'Transporte',
  'transport.airportCodeUnresolved': 'Could not resolve airport code "{code}". Use search_airports to find a valid IATA code, or supply lat/lng directly.',
  'transport.endpointMissingCoordinates': 'Endpoint "{name}" is missing coordinates. For flights set "code" to the IATA airport code; for other transport types supply lat/lng.',
};
export default transport;
