import type { TranslationStrings } from '../types';

const transport: TranslationStrings = {
  'transport.addTransport': 'Thêm phương tiện di chuyển',
  'transport.modalTitle.create': 'Thêm phương tiện di chuyển',
  'transport.modalTitle.edit': 'Chỉnh sửa phương tiện đi lại',
  'transport.title': 'Di chuyển',
  'transport.addManual': 'Phương tiện',
  'transport.airportCodeUnresolved': 'Could not resolve airport code "{code}". Use search_airports to find a valid IATA code, or supply lat/lng directly.',
  'transport.endpointMissingCoordinates': 'Endpoint "{name}" is missing coordinates. For flights set "code" to the IATA airport code; for other transport types supply lat/lng.',
};
export default transport;
