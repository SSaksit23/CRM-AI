// src/services/configurationApi.ts
import axios from 'axios';

const API_BASE_URL = 'https://ai-tessw.onrender.com/api/configuration';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Function to get configuration for a specific section
export const getConfiguration = async (section: string) => {
  try {
    const response = await apiClient.get(`/${section}`);
    return response.data;
  } catch (error) {
    console.error(`Error fetching ${section} configuration:`, error);
    throw error;
  }
};

// Function to update configuration for a specific section
export const updateConfiguration = async (section: string, config: any) => {
  try {
    const response = await apiClient.post(`/${section}`, config);
    return response.data;
  } catch (error) {
    console.error(`Error updating ${section} configuration:`, error);
    throw error;
  }
};

// Function to reset configuration for a specific section
export const resetConfiguration = async (section: string) => {
  try {
    const response = await apiClient.post(`/reset/${section}`);
    return response.data;
  } catch (error) {
    console.error(`Error resetting ${section} configuration:`, error);
    throw error;
  }
};