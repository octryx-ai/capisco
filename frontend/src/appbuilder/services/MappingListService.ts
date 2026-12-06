import axios from 'axios';
import i18next from 'i18next';

/** The language the list is written in: its texts are registered for translation as texts of that language. */
const authorLanguage = (): string => encodeURIComponent(String(i18next.language || 'en').split('-')[0].toLowerCase());
import { translate } from '../utils/translate';

// We'll need to pass auth context methods to the service
let getBackendUrl: (() => string) | null = null;
let getApiHeaders: (() => any) | null = null;

export const setAuthContext = (backendUrlFn: () => string, apiHeadersFn: () => any) => {
  getBackendUrl = backendUrlFn;
  getApiHeaders = apiHeadersFn;
};

export interface MappingItemDto {
  id?: number;
  sourceValue?: string;
  sourceValues?: string[];
  displayValue: string;
  textValue?: string;
  customRenderer?: string;
  customStyle?: string;
  iconName?: string;
  iconColor?: string;
  backgroundColor?: string;
  textColor?: string;
  iconDisplayMode?: string;
  sortOrder?: number;
  isActive?: boolean;
}

export interface MappingListDto {
  id?: number;
  /** Owning workspace; null = Global. On create only a wish the server checks. */
  workspaceId?: number | null;
  global?: boolean;
  assignedWorkspaceIds?: number[];
  name: string;
  description?: string;
  type: string;
  items?: MappingItemDto[];
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
  updatedBy?: string;
  isActive?: boolean;
  isSystem?: boolean;
}

class MappingListService {
  private getBaseUrl() {
    if (!getBackendUrl) {
      throw new Error('Auth context not set. Call setAuthContext first.');
    }
    return `${getBackendUrl()}/api/appbuilder/mapping-lists`;
  }

  private getHeaders() {
    if (!getApiHeaders) {
      throw new Error('Auth context not set. Call setAuthContext first.');
    }
    return getApiHeaders();
  }

  async getAllMappingLists(workspaceId?: number | null): Promise<MappingListDto[]> {
    const query = workspaceId ? `?workspaceId=${workspaceId}` : '';
    const response = await axios.get(`${this.getBaseUrl()}${query}`, { headers: this.getHeaders() });
    return response.data;
  }

  async getMappingListsByType(type: string): Promise<MappingListDto[]> {
    const response = await axios.get(`${this.getBaseUrl()}/type/${type}`, { headers: this.getHeaders() });
    return response.data;
  }

  async getMappingListById(id: number): Promise<MappingListDto> {
    const response = await axios.get(`${this.getBaseUrl()}/${id}`, { headers: this.getHeaders() });
    return response.data;
  }

  async createMappingList(mappingList: MappingListDto): Promise<MappingListDto> {
    const response = await axios.post(`${this.getBaseUrl()}?lang=${authorLanguage()}`, mappingList, { headers: this.getHeaders() });
    return response.data;
  }

  async checkMappingListExists(name: string): Promise<boolean> {
    const response = await axios.get(`${this.getBaseUrl()}/exists/${encodeURIComponent(name)}`, { headers: this.getHeaders() });
    return response.data;
  }

  async createOrUpdateMappingListByName(mappingList: MappingListDto, overwrite: boolean = false): Promise<MappingListDto> {
    const url = `${this.getBaseUrl()}?${overwrite ? 'overwrite=true&' : ''}lang=${authorLanguage()}`;
    const response = await axios.post(url, mappingList, { headers: this.getHeaders() });
    return response.data;
  }

  async updateMappingList(id: number, mappingList: MappingListDto): Promise<MappingListDto> {
    const response = await axios.put(`${this.getBaseUrl()}/${id}?lang=${authorLanguage()}`, mappingList, { headers: this.getHeaders() });
    return response.data;
  }

  async deleteMappingList(id: number): Promise<void> {
    await axios.delete(`${this.getBaseUrl()}/${id}`, { headers: this.getHeaders() });
  }

  // Helper method to create default mapping types
  // Labels go through i18n (lists.type.*) - only the keys are here.
  getDefaultMappingTypes(): Array<{value: string, label: string}> {
    // Not a component, so no useTranslation here - the shared helper falls
    // back to the English default when i18next is not initialised yet.
    const typeLabel = (key: string, fallback: string): string =>
      translate(`lists.type.${key}`, fallback);
    return [
      { value: 'general', label: typeLabel('general', 'General') },
      { value: 'status', label: typeLabel('status', 'Status') },
      { value: 'priority', label: typeLabel('priority', 'Priority') },
      { value: 'category', label: typeLabel('category', 'Category') },
      { value: 'currency', label: typeLabel('currency', 'Currency') },
      { value: 'country', label: typeLabel('country', 'Country') },
      { value: 'language', label: typeLabel('language', 'Language') },
      { value: 'custom', label: typeLabel('custom', 'Custom') }
    ];
  }

  // Helper method to create ISO 4217 currency list
  getISO4217CurrencyList(): MappingListDto {
    return {
      name: 'ISO 4217 currencies',
      description: 'Standard ISO 4217 currency codes with the numeric codes as values',
      type: 'currency',
      items: [
        { sourceValue: '784', displayValue: 'AED - United Arab Emirates Dirham', customRenderer: '', sortOrder: 0, isActive: true },
        { sourceValue: '971', displayValue: 'AFN - Afghan Afghani', customRenderer: '', sortOrder: 1, isActive: true },
        { sourceValue: '008', displayValue: 'ALL - Albanian Lek', customRenderer: '', sortOrder: 2, isActive: true },
        { sourceValue: '051', displayValue: 'AMD - Armenian Dram', customRenderer: '', sortOrder: 3, isActive: true },
        { sourceValue: '973', displayValue: 'AOA - Angolan Kwanza', customRenderer: '', sortOrder: 4, isActive: true },
        { sourceValue: '032', displayValue: 'ARS - Argentine Peso', customRenderer: '', sortOrder: 5, isActive: true },
        { sourceValue: '036', displayValue: 'AUD - Australian Dollar', customRenderer: '', sortOrder: 6, isActive: true },
        { sourceValue: '944', displayValue: 'AZN - Azerbaijani Manat', customRenderer: '', sortOrder: 7, isActive: true },
        { sourceValue: '977', displayValue: 'BAM - Bosnia-Herzegovina Convertible Mark', customRenderer: '', sortOrder: 8, isActive: true },
        { sourceValue: '050', displayValue: 'BDT - Bangladeshi Taka', customRenderer: '', sortOrder: 9, isActive: true },
        { sourceValue: '975', displayValue: 'BGN - Bulgarian Lev', customRenderer: '', sortOrder: 10, isActive: true },
        { sourceValue: '048', displayValue: 'BHD - Bahraini Dinar', customRenderer: '', sortOrder: 11, isActive: true },
        { sourceValue: '108', displayValue: 'BIF - Burundian Franc', customRenderer: '', sortOrder: 12, isActive: true },
        { sourceValue: '096', displayValue: 'BND - Brunei Dollar', customRenderer: '', sortOrder: 13, isActive: true },
        { sourceValue: '068', displayValue: 'BOB - Bolivian Boliviano', customRenderer: '', sortOrder: 14, isActive: true },
        { sourceValue: '986', displayValue: 'BRL - Brazilian Real', customRenderer: '', sortOrder: 15, isActive: true },
        { sourceValue: '124', displayValue: 'CAD - Canadian Dollar', customRenderer: '', sortOrder: 16, isActive: true },
        { sourceValue: '976', displayValue: 'CDF - Congolese Franc', customRenderer: '', sortOrder: 17, isActive: true },
        { sourceValue: '756', displayValue: 'CHF - Swiss Franc', customRenderer: '', sortOrder: 18, isActive: true },
        { sourceValue: '152', displayValue: 'CLP - Chilean Peso', customRenderer: '', sortOrder: 19, isActive: true },
        { sourceValue: '156', displayValue: 'CNY - Chinese Yuan', customRenderer: '', sortOrder: 20, isActive: true },
        { sourceValue: '170', displayValue: 'COP - Colombian Peso', customRenderer: '', sortOrder: 21, isActive: true },
        { sourceValue: '188', displayValue: 'CRC - Costa Rican Colón', customRenderer: '', sortOrder: 22, isActive: true },
        { sourceValue: '203', displayValue: 'CZK - Czech Koruna', customRenderer: '', sortOrder: 23, isActive: true },
        { sourceValue: '208', displayValue: 'DKK - Danish Krone', customRenderer: '', sortOrder: 24, isActive: true },
        { sourceValue: '214', displayValue: 'DOP - Dominican Peso', customRenderer: '', sortOrder: 25, isActive: true },
        { sourceValue: '012', displayValue: 'DZD - Algerian Dinar', customRenderer: '', sortOrder: 26, isActive: true },
        { sourceValue: '818', displayValue: 'EGP - Egyptian Pound', customRenderer: '', sortOrder: 27, isActive: true },
        { sourceValue: '232', displayValue: 'ERN - Eritrean Nakfa', customRenderer: '', sortOrder: 28, isActive: true },
        { sourceValue: '230', displayValue: 'ETB - Ethiopian Birr', customRenderer: '', sortOrder: 29, isActive: true },
        { sourceValue: '978', displayValue: 'EUR - Euro', customRenderer: '', sortOrder: 30, isActive: true },
        { sourceValue: '826', displayValue: 'GBP - British Pound', customRenderer: '', sortOrder: 31, isActive: true },
        { sourceValue: '981', displayValue: 'GEL - Georgian Lari', customRenderer: '', sortOrder: 32, isActive: true },
        { sourceValue: '936', displayValue: 'GHS - Ghanaian Cedi', customRenderer: '', sortOrder: 33, isActive: true },
        { sourceValue: '324', displayValue: 'GNF - Guinean Franc', customRenderer: '', sortOrder: 34, isActive: true },
        { sourceValue: '320', displayValue: 'GTQ - Guatemalan Quetzal', customRenderer: '', sortOrder: 35, isActive: true },
        { sourceValue: '344', displayValue: 'HKD - Hong Kong Dollar', customRenderer: '', sortOrder: 36, isActive: true },
        { sourceValue: '340', displayValue: 'HNL - Honduran Lempira', customRenderer: '', sortOrder: 37, isActive: true },
        { sourceValue: '191', displayValue: 'HRK - Croatian Kuna', customRenderer: '', sortOrder: 38, isActive: true },
        { sourceValue: '348', displayValue: 'HUF - Hungarian Forint', customRenderer: '', sortOrder: 39, isActive: true },
        { sourceValue: '360', displayValue: 'IDR - Indonesian Rupiah', customRenderer: '', sortOrder: 40, isActive: true },
        { sourceValue: '376', displayValue: 'ILS - Israeli New Shekel', customRenderer: '', sortOrder: 41, isActive: true },
        { sourceValue: '356', displayValue: 'INR - Indian Rupee', customRenderer: '', sortOrder: 42, isActive: true },
        { sourceValue: '368', displayValue: 'IQD - Iraqi Dinar', customRenderer: '', sortOrder: 43, isActive: true },
        { sourceValue: '364', displayValue: 'IRR - Iranian Rial', customRenderer: '', sortOrder: 44, isActive: true },
        { sourceValue: '352', displayValue: 'ISK - Icelandic Króna', customRenderer: '', sortOrder: 45, isActive: true },
        { sourceValue: '392', displayValue: 'JPY - Japanese Yen', customRenderer: '', sortOrder: 46, isActive: true },
        { sourceValue: '400', displayValue: 'JOD - Jordanian Dinar', customRenderer: '', sortOrder: 47, isActive: true },
        { sourceValue: '404', displayValue: 'KES - Kenyan Shilling', customRenderer: '', sortOrder: 48, isActive: true },
        { sourceValue: '417', displayValue: 'KGS - Kyrgyz Som', customRenderer: '', sortOrder: 49, isActive: true },
        { sourceValue: '116', displayValue: 'KHR - Cambodian Riel', customRenderer: '', sortOrder: 50, isActive: true },
        { sourceValue: '174', displayValue: 'KMF - Comorian Franc', customRenderer: '', sortOrder: 51, isActive: true },
        { sourceValue: '408', displayValue: 'KPW - North Korean Won', customRenderer: '', sortOrder: 52, isActive: true },
        { sourceValue: '410', displayValue: 'KRW - South Korean Won', customRenderer: '', sortOrder: 53, isActive: true },
        { sourceValue: '414', displayValue: 'KWD - Kuwaiti Dinar', customRenderer: '', sortOrder: 54, isActive: true },
        { sourceValue: '398', displayValue: 'KZT - Kazakhstani Tenge', customRenderer: '', sortOrder: 55, isActive: true },
        { sourceValue: '418', displayValue: 'LAK - Laotian Kip', customRenderer: '', sortOrder: 56, isActive: true },
        { sourceValue: '422', displayValue: 'LBP - Lebanese Pound', customRenderer: '', sortOrder: 57, isActive: true },
        { sourceValue: '144', displayValue: 'LKR - Sri Lankan Rupee', customRenderer: '', sortOrder: 58, isActive: true },
        { sourceValue: '430', displayValue: 'LRD - Liberian Dollar', customRenderer: '', sortOrder: 59, isActive: true },
        { sourceValue: '426', displayValue: 'LSL - Lesotho Loti', customRenderer: '', sortOrder: 60, isActive: true },
        { sourceValue: '434', displayValue: 'LYD - Libyan Dinar', customRenderer: '', sortOrder: 61, isActive: true },
        { sourceValue: '504', displayValue: 'MAD - Moroccan Dirham', customRenderer: '', sortOrder: 62, isActive: true },
        { sourceValue: '498', displayValue: 'MDL - Moldovan Leu', customRenderer: '', sortOrder: 63, isActive: true },
        { sourceValue: '969', displayValue: 'MGA - Malagasy Ariary', customRenderer: '', sortOrder: 64, isActive: true },
        { sourceValue: '807', displayValue: 'MKD - Macedonian Denar', customRenderer: '', sortOrder: 65, isActive: true },
        { sourceValue: '104', displayValue: 'MMK - Myanmar Kyat', customRenderer: '', sortOrder: 66, isActive: true },
        { sourceValue: '496', displayValue: 'MNT - Mongolian Tugrik', customRenderer: '', sortOrder: 67, isActive: true },
        { sourceValue: '446', displayValue: 'MOP - Macanese Pataca', customRenderer: '', sortOrder: 68, isActive: true },
        { sourceValue: '929', displayValue: 'MRU - Mauritanian Ouguiya', customRenderer: '', sortOrder: 69, isActive: true },
        { sourceValue: '480', displayValue: 'MUR - Mauritian Rupee', customRenderer: '', sortOrder: 70, isActive: true },
        { sourceValue: '462', displayValue: 'MVR - Maldivian Rufiyaa', customRenderer: '', sortOrder: 71, isActive: true },
        { sourceValue: '454', displayValue: 'MWK - Malawian Kwacha', customRenderer: '', sortOrder: 72, isActive: true },
        { sourceValue: '484', displayValue: 'MXN - Mexican Peso', customRenderer: '', sortOrder: 73, isActive: true },
        { sourceValue: '458', displayValue: 'MYR - Malaysian Ringgit', customRenderer: '', sortOrder: 74, isActive: true },
        { sourceValue: '943', displayValue: 'MZN - Mozambican Metical', customRenderer: '', sortOrder: 75, isActive: true },
        { sourceValue: '516', displayValue: 'NAD - Namibian Dollar', customRenderer: '', sortOrder: 76, isActive: true },
        { sourceValue: '566', displayValue: 'NGN - Nigerian Naira', customRenderer: '', sortOrder: 77, isActive: true },
        { sourceValue: '558', displayValue: 'NIO - Nicaraguan Córdoba', customRenderer: '', sortOrder: 78, isActive: true },
        { sourceValue: '578', displayValue: 'NOK - Norwegian Krone', customRenderer: '', sortOrder: 79, isActive: true },
        { sourceValue: '524', displayValue: 'NPR - Nepalese Rupee', customRenderer: '', sortOrder: 80, isActive: true },
        { sourceValue: '554', displayValue: 'NZD - New Zealand Dollar', customRenderer: '', sortOrder: 81, isActive: true },
        { sourceValue: '512', displayValue: 'OMR - Omani Rial', customRenderer: '', sortOrder: 82, isActive: true },
        { sourceValue: '590', displayValue: 'PAB - Panamanian Balboa', customRenderer: '', sortOrder: 83, isActive: true },
        { sourceValue: '604', displayValue: 'PEN - Peruvian Sol', customRenderer: '', sortOrder: 84, isActive: true },
        { sourceValue: '598', displayValue: 'PGK - Papua New Guinean Kina', customRenderer: '', sortOrder: 85, isActive: true },
        { sourceValue: '608', displayValue: 'PHP - Philippine Peso', customRenderer: '', sortOrder: 86, isActive: true },
        { sourceValue: '586', displayValue: 'PKR - Pakistani Rupee', customRenderer: '', sortOrder: 87, isActive: true },
        { sourceValue: '985', displayValue: 'PLN - Polish Zloty', customRenderer: '', sortOrder: 88, isActive: true },
        { sourceValue: '600', displayValue: 'PYG - Paraguayan Guarani', customRenderer: '', sortOrder: 89, isActive: true },
        { sourceValue: '634', displayValue: 'QAR - Qatari Riyal', customRenderer: '', sortOrder: 90, isActive: true },
        { sourceValue: '946', displayValue: 'RON - Romanian Leu', customRenderer: '', sortOrder: 91, isActive: true },
        { sourceValue: '941', displayValue: 'RSD - Serbian Dinar', customRenderer: '', sortOrder: 92, isActive: true },
        { sourceValue: '643', displayValue: 'RUB - Russian Ruble', customRenderer: '', sortOrder: 93, isActive: true },
        { sourceValue: '646', displayValue: 'RWF - Rwandan Franc', customRenderer: '', sortOrder: 94, isActive: true },
        { sourceValue: '682', displayValue: 'SAR - Saudi Riyal', customRenderer: '', sortOrder: 95, isActive: true },
        { sourceValue: '090', displayValue: 'SBD - Solomon Islands Dollar', customRenderer: '', sortOrder: 96, isActive: true },
        { sourceValue: '690', displayValue: 'SCR - Seychellois Rupee', customRenderer: '', sortOrder: 97, isActive: true },
        { sourceValue: '938', displayValue: 'SDG - Sudanese Pound', customRenderer: '', sortOrder: 98, isActive: true },
        { sourceValue: '752', displayValue: 'SEK - Swedish Krona', customRenderer: '', sortOrder: 99, isActive: true },
        { sourceValue: '702', displayValue: 'SGD - Singapore Dollar', customRenderer: '', sortOrder: 100, isActive: true },
        { sourceValue: '694', displayValue: 'SLL - Sierra Leonean Leone (1964—2022)', customRenderer: '', sortOrder: 101, isActive: true },
        { sourceValue: '706', displayValue: 'SOS - Somali Shilling', customRenderer: '', sortOrder: 102, isActive: true },
        { sourceValue: '968', displayValue: 'SRD - Surinamese Dollar', customRenderer: '', sortOrder: 103, isActive: true },
        { sourceValue: '748', displayValue: 'SZL - Swazi Lilangeni', customRenderer: '', sortOrder: 104, isActive: true },
        { sourceValue: '764', displayValue: 'THB - Thai Baht', customRenderer: '', sortOrder: 105, isActive: true },
        { sourceValue: '972', displayValue: 'TJS - Tajikistani Somoni', customRenderer: '', sortOrder: 106, isActive: true },
        { sourceValue: '934', displayValue: 'TMT - Turkmenistani Manat', customRenderer: '', sortOrder: 107, isActive: true },
        { sourceValue: '788', displayValue: 'TND - Tunisian Dinar', customRenderer: '', sortOrder: 108, isActive: true },
        { sourceValue: '776', displayValue: 'TOP - Tongan Paʻanga', customRenderer: '', sortOrder: 109, isActive: true },
        { sourceValue: '949', displayValue: 'TRY - Turkish Lira', customRenderer: '', sortOrder: 110, isActive: true },
        { sourceValue: '780', displayValue: 'TTD - Trinidad & Tobago Dollar', customRenderer: '', sortOrder: 111, isActive: true },
        { sourceValue: '901', displayValue: 'TWD - New Taiwan Dollar', customRenderer: '', sortOrder: 112, isActive: true },
        { sourceValue: '834', displayValue: 'TZS - Tanzanian Shilling', customRenderer: '', sortOrder: 113, isActive: true },
        { sourceValue: '980', displayValue: 'UAH - Ukrainian Hryvnia', customRenderer: '', sortOrder: 114, isActive: true },
        { sourceValue: '800', displayValue: 'UGX - Ugandan Shilling', customRenderer: '', sortOrder: 115, isActive: true },
        { sourceValue: '840', displayValue: 'USD - US Dollar', customRenderer: '', sortOrder: 116, isActive: true },
        { sourceValue: '858', displayValue: 'UYU - Uruguayan Peso', customRenderer: '', sortOrder: 117, isActive: true },
        { sourceValue: '860', displayValue: 'UZS - Uzbekistani Som', customRenderer: '', sortOrder: 118, isActive: true },
        { sourceValue: '928', displayValue: 'VES - Venezuelan Bolívar', customRenderer: '', sortOrder: 119, isActive: true },
        { sourceValue: '704', displayValue: 'VND - Vietnamese Dong', customRenderer: '', sortOrder: 120, isActive: true },
        { sourceValue: '548', displayValue: 'VUV - Vanuatu Vatu', customRenderer: '', sortOrder: 121, isActive: true },
        { sourceValue: '882', displayValue: 'WST - Samoan Tala', customRenderer: '', sortOrder: 122, isActive: true },
        { sourceValue: '950', displayValue: 'XAF - Central African CFA Franc', customRenderer: '', sortOrder: 123, isActive: true },
        { sourceValue: '951', displayValue: 'XCD - East Caribbean Dollar', customRenderer: '', sortOrder: 124, isActive: true },
        { sourceValue: '952', displayValue: 'XOF - West African CFA Franc', customRenderer: '', sortOrder: 125, isActive: true },
        { sourceValue: '953', displayValue: 'XPF - CFP Franc', customRenderer: '', sortOrder: 126, isActive: true },
        { sourceValue: '886', displayValue: 'YER - Yemeni Rial', customRenderer: '', sortOrder: 127, isActive: true },
        { sourceValue: '710', displayValue: 'ZAR - South African Rand', customRenderer: '', sortOrder: 128, isActive: true },
        { sourceValue: '967', displayValue: 'ZMW - Zambian Kwacha', customRenderer: '', sortOrder: 129, isActive: true },
        { sourceValue: '932', displayValue: 'ZWL - Zimbabwean Dollar (2009–2024)', customRenderer: '', sortOrder: 130, isActive: true }
      ],
      isActive: true,
      isSystem: true
    };
  }
}

export default new MappingListService();