/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Origin of the patient app, used in invite links and QR codes (e.g. https://patient.example.org). */
  readonly VITE_PATIENT_APP_URL?: string;
}
