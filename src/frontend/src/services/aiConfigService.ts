import { request } from './apiClient';

export interface AiRuntimeConfig {
  duplicateDetection: boolean;
  duplicateSimilarity: number;
  generatedDetection: boolean;
  generatedConfidence: number;
  exifDigitalCheck: boolean;
  metadataConsistencyCheck: boolean;
  automaticClassification: boolean;
  keywordSuggestion: boolean;
  maximumTags: number;
  autoApproveWhenClean: boolean;
  analytics: boolean;
  automaticReports: boolean;
}

export const DEFAULT_AI_RUNTIME_CONFIG: AiRuntimeConfig = {
  duplicateDetection: true,
  duplicateSimilarity: 90,
  generatedDetection: true,
  generatedConfidence: 70,
  exifDigitalCheck: true,
  metadataConsistencyCheck: true,
  automaticClassification: true,
  keywordSuggestion: true,
  maximumTags: 5,
  autoApproveWhenClean: true,
  analytics: true,
  automaticReports: true,
};

export const aiConfigService = {
  getConfig: () => request<AiRuntimeConfig>('/ai-config'),
  updateConfig: (config: AiRuntimeConfig) =>
    request<AiRuntimeConfig>('/admin/ai-config', {
      method: 'PUT',
      body: JSON.stringify(config),
    }),
};
