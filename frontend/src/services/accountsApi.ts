import api from '@/services/api';

export async function getAnonymizationSalt(): Promise<string> {
  const { data } = await api.get<{ salt: string }>('/auth/anonymization-salt/');
  return data.salt;
}
