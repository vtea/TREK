import type { TranslationStrings } from '../types';

const transport: TranslationStrings = {
  'transport.addTransport': '移動手段を追加',
  'transport.modalTitle.create': '移動手段を追加',
  'transport.modalTitle.edit': '移動手段を編集',
  'transport.title': '移動手段',
  'transport.addManual': '交通',
  'transport.airportCodeUnresolved': 'Could not resolve airport code "{code}". Use search_airports to find a valid IATA code, or supply lat/lng directly.',
  'transport.endpointMissingCoordinates': 'Endpoint "{name}" is missing coordinates. For flights set "code" to the IATA airport code; for other transport types supply lat/lng.',
};
export default transport;
