import type { TranslationStrings } from '../types';

const transport: TranslationStrings = {
  'transport.addTransport': '교통 추가',
  'transport.modalTitle.create': '교통 추가',
  'transport.modalTitle.edit': '교통 편집',
  'transport.title': '교통',
  'transport.addManual': '교통',
  'transport.airportCodeUnresolved': 'Could not resolve airport code "{code}". Use search_airports to find a valid IATA code, or supply lat/lng directly.',
  'transport.endpointMissingCoordinates': 'Endpoint "{name}" is missing coordinates. For flights set "code" to the IATA airport code; for other transport types supply lat/lng.',
};
export default transport;
