export type Lang = 'es' | 'en'

const es = {
  title: 'Data room',
  operations: 'Operaciones',
  admin: 'Admin',
  logout: 'Salir',
  loginTitle: 'Acceso al data room',
  loginIntro: 'Escribe tu email y te enviaremos un enlace para entrar. No hace falta contraseña.',
  email: 'Email',
  sendLink: 'Enviar enlace',
  checkEmail: 'Revisa tu correo',
  checkEmailText: 'Si tu email tiene acceso, recibirás un enlace de dataroom@mnopi.com en unos minutos. Caduca en 15 minutos. Revisa también la carpeta de spam.',
  confirmTitle: 'Entrar al data room',
  confirmText: 'Pulsa el botón para iniciar sesión en este navegador.',
  enter: 'Entrar',
  invalidLink: 'El enlace no es válido o ha caducado. Pide uno nuevo.',
  requestNew: 'Pedir un enlace nuevo',
  noOperations: 'No tienes acceso a ninguna operación.',
  noDocuments: 'Todavía no hay documentos.',
  view: 'Ver',
  download: 'Descargar',
  updated: 'Actualizado',
  confidential: 'Material confidencial. Cada descarga queda registrada y los PDF llevan una marca de agua con tu email.',
  general: 'General',
  forbidden: 'No tienes acceso a este contenido.',
  notFound: 'No encontrado.',
  watermarkError: 'Este documento no se puede servir ahora mismo. Contacta con jose@mnopi.com.',
  privacy: 'Política de privacidad',
  legal: 'Aviso legal',
  mailSubject: 'Tu enlace de acceso al data room de mnopi',
  mailBody: 'Hola:\n\nEste es tu enlace para entrar al data room de mnopi. Caduca en 15 minutos y solo se puede usar una vez:\n\n{link}\n\nSi no lo has pedido tú, ignora este correo.\n\nmnopi',
  tooMany: 'Has pedido demasiados enlaces. Espera una hora e inténtalo de nuevo.',
}

const en: typeof es = {
  title: 'Data room',
  operations: 'Deals',
  admin: 'Admin',
  logout: 'Sign out',
  loginTitle: 'Data room access',
  loginIntro: 'Enter your email and we will send you a sign-in link. No password needed.',
  email: 'Email',
  sendLink: 'Send link',
  checkEmail: 'Check your inbox',
  checkEmailText: 'If your email has access, you will receive a link from dataroom@mnopi.com within a few minutes. It expires in 15 minutes. Please also check your spam folder.',
  confirmTitle: 'Enter the data room',
  confirmText: 'Press the button to sign in on this browser.',
  enter: 'Sign in',
  invalidLink: 'This link is invalid or has expired. Please request a new one.',
  requestNew: 'Request a new link',
  noOperations: 'You do not have access to any deal.',
  noDocuments: 'No documents yet.',
  view: 'View',
  download: 'Download',
  updated: 'Updated',
  confidential: 'Confidential material. Every download is logged and PDFs carry a watermark with your email.',
  general: 'General',
  forbidden: 'You do not have access to this content.',
  notFound: 'Not found.',
  watermarkError: 'This document cannot be served right now. Please contact jose@mnopi.com.',
  privacy: 'Privacy Policy',
  legal: 'Legal Notice',
  mailSubject: 'Your sign-in link to the mnopi data room',
  mailBody: 'Hello,\n\nHere is your link to sign in to the mnopi data room. It expires in 15 minutes and can only be used once:\n\n{link}\n\nIf you did not request it, please ignore this email.\n\nmnopi',
  tooMany: 'Too many links requested. Please wait an hour and try again.',
}

export type Dict = typeof es
export const dicts: Record<Lang, Dict> = { es, en }

export function pickLang(cookie: string | undefined, acceptLanguage: string | undefined): Lang {
  if (cookie === 'es' || cookie === 'en') return cookie
  return (acceptLanguage ?? '').toLowerCase().startsWith('es') ? 'es' : 'en'
}
