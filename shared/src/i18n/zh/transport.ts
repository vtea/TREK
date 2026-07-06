import type { TranslationStrings } from '../types';

const transport: TranslationStrings = {
  'transport.addTransport': '添加交通',
  'transport.modalTitle.create': '添加交通',
  'transport.modalTitle.edit': '编辑交通',
  'transport.title': '交通',
  'transport.addManual': '交通',
  'transport.airportCodeUnresolved': 'Could not resolve airport code "{code}". Use search_airports to find a valid IATA code, or supply lat/lng directly.',
  'transport.endpointMissingCoordinates': 'Endpoint "{name}" is missing coordinates. For flights set "code" to the IATA airport code; for other transport types supply lat/lng.',
};
export default transport;
