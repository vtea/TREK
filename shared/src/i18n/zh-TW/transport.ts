import type { TranslationStrings } from '../types';

const transport: TranslationStrings = {
  'transport.addTransport': '新增交通',
  'transport.modalTitle.create': '新增交通',
  'transport.modalTitle.edit': '編輯交通',
  'transport.title': '交通',
  'transport.addManual': '交通',
  'transport.airportCodeUnresolved': 'Could not resolve airport code "{code}". Use search_airports to find a valid IATA code, or supply lat/lng directly.',
  'transport.endpointMissingCoordinates': 'Endpoint "{name}" is missing coordinates. For flights set "code" to the IATA airport code; for other transport types supply lat/lng.',
};
export default transport;
