/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Mail, Lock, User as UserIcon, ArrowRight, Eye, EyeOff, Sparkles, Check, KeyRound, ArrowLeft, Feather, BookOpen, PenTool, Users } from 'lucide-react';
import { User } from '../types';
import { setAuthToken } from '../utils/auth';
import { apiPost } from '../utils/api';
import Logo from './Logo';
import GoogleSignInButton from './GoogleSignInButton';

// La connexion Google n'apparaît que si un Client ID est configuré au build.
type GenderChoice = 'Homme' | 'Femme' | 'Autre' | 'NonPrecise';
const GENDER_CHOICES: { value: GenderChoice; label: string }[] = [
  { value: 'Femme', label: 'Femme' },
  { value: 'Homme', label: 'Homme' },
  { value: 'Autre', label: 'Autre' },
  { value: 'NonPrecise', label: 'Préfère ne pas dire' },
];

const GOOGLE_ENABLED = !!(import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined);

interface AuthViewProps {
  onLoginSuccess: (user: User) => void;
  onRegisterSuccess: (newUser: User) => void;
}

// Avatar par défaut LOCAL (SVG embarqué) : toujours affichable, contrairement aux
// anciennes URLs Unsplash qui pouvaient ne pas charger (réseau / CORS).
function defaultAvatarFor(name: string): string {
  const initial = (name.trim()[0] || 'P').toUpperCase();
  const palettes = [['#7C3AED', '#5626A8'], ['#9B78EA', '#E0502F'], ['#EBE4FB', '#F0B92A'], ['#241A14', '#6B5A48']];
  const idx = (initial.charCodeAt(0) || 0) % palettes.length;
  const [c1, c2] = palettes[idx];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="160" height="160" fill="url(#g)"/><text x="80" y="80" dy="0.36em" text-anchor="middle" font-family="Inter, sans-serif" font-size="78" font-weight="700" fill="#ffffff">${initial}</text></svg>`;
  if (typeof window !== 'undefined' && typeof window.btoa === 'function') {
    return `data:image/svg+xml;base64,${window.btoa(svg)}`;
  }
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export default function AuthView({ onLoginSuccess, onRegisterSuccess }: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'otp' | 'new-password'>('login');
  
  // Form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState<GenderChoice | ''>('');
  const [role, setRole] = useState<'Lecteur' | 'Auteur'>('Lecteur');
  const [favoriteGenres, setFavoriteGenres] = useState<string[]>([]);
  
  // OTP related states
  const [otpCode, setOtpCode] = useState(['', '', '', '', '', '']);
  const [otpReason, setOtpReason] = useState<'register' | 'reset'>('register');
  const [pendingUser, setPendingUser] = useState<any>(null);
  const [verifiedOtpCode, setVerifiedOtpCode] = useState('');

  // Styling & visibility states
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Genre Options
  const GENRE_OPTIONS = [
    'Science-Fiction',
    'Thriller & Policier',
    'Romance',
    'Fantasy',
    'Drame',
    'Poésie'
  ];

  const handleToggleGenre = (genre: string) => {
    if (favoriteGenres.includes(genre)) {
      setFavoriteGenres(favoriteGenres.filter(g => g !== genre));
    } else {
      setFavoriteGenres([...favoriteGenres, genre]);
    }
  };

  // 1. Connection (Login) Action
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!email || !password) {
      setErrorMsg('Veuillez remplir tous les champs requis.');
      return;
    }

    setIsLoading(true);

    try {
      // E-mail nettoyé (espaces + casse) : un espace résiduel ne doit pas faire
      // échouer une connexion pourtant valide.
      const data = await apiPost('/api/auth/login', { email: email.trim().toLowerCase(), password }, 45000);
      // Token gardé en mémoire (pas dans localStorage) ; le serveur a aussi posé
      // un cookie httpOnly pour la persistance après rechargement.
      setAuthToken(data.token);
      setSuccessMsg('Connexion réussie !');
      onLoginSuccess(data.user);
    } catch (error: any) {
      setErrorMsg(error?.message || 'Connexion impossible.');
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Pre-Registration to trigger OTP
  const handlePreRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!username || !email || !password || !birthDate) {
      setErrorMsg('Veuillez remplir toutes les informations, y compris la date de naissance.');
      return;
    }

    // Validate if birthDate is a reasonable past date
    const selectedDate = new Date(birthDate);
    const today = new Date();
    if (isNaN(selectedDate.getTime()) || selectedDate >= today) {
      setErrorMsg('La date de naissance doit se situer dans le passé.');
      return;
    }

    // Âge minimum : 13 ans (garde-fou cohérent avec les classifications de contenu).
    const ageYears = (today.getTime() - selectedDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
    if (ageYears < 13) {
      setErrorMsg('Vous devez avoir au moins 13 ans pour créer un compte.');
      return;
    }

    if (!gender) {
      setErrorMsg('Choisissez une option pour « Genre ».');
      return;
    }

    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
      setErrorMsg('Le mot de passe doit contenir au moins 8 caractères, dont une lettre et un chiffre.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();

    setIsLoading(true);

    try {
      const data = await apiPost('/api/auth/otp/request', { email: cleanEmail, reason: 'register' }, 45000);

      setOtpReason('register');
      setPendingUser({
        username,
        email: cleanEmail,
        role,
        // Avatar par défaut LOCAL (toujours affichable). L'id est généré par le serveur.
        avatar: defaultAvatarFor(username),
        bio: `Nouvelle plume littéraire. Explorant les archipels de la pensée.`,
        followers: [],
        following: [],
        isVerified: false,
        signUpDate: new Date().toISOString().split('T')[0],
        favoriteGenres,
        birthDate,
        // Le modele ne connait que Homme/Femme : les autres choix restent non renseignes.
        gender: gender === 'Homme' || gender === 'Femme' ? gender : undefined
      });

      setMode('otp');
      // Repli : le serveur renvoie le code directement quand l'e-mail n'a pas pu
      // partir (service non configuré, OU compte Brevo neuf encore restreint,
      // quota…). On pré-remplit les 6 cases pour que l'inscription aboutisse
      // quand même — l'envoi par e-mail redeviendra la norme une fois Brevo prêt.
      if (typeof data.devCode === 'string' && /^\d{6}$/.test(data.devCode)) {
        setOtpCode(data.devCode.split(''));
        setSuccessMsg(data.emailError
          ? "L'e-mail n'a pas pu être envoyé : code pré-rempli, touchez « Vérifier le code »."
          : 'Code de validation pré-rempli. Touchez « Vérifier le Code ».');
      } else {
        setSuccessMsg(data.message || 'Code de validation envoyé par e-mail.');
      }
    } catch (error: any) {
      setErrorMsg(error?.message || "Impossible d'envoyer le code OTP.");
    } finally {
      setIsLoading(false);
    }
  };

  // 3. Password Reset Trigger to OTP
  const handleRequestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!email) {
      setErrorMsg('Veuillez saisir votre adresse e-mail.');
      return;
    }

    setIsLoading(true);

    try {
      const data = await apiPost('/api/auth/otp/request', { email: email.trim().toLowerCase(), reason: 'reset' }, 45000);
      setOtpReason('reset');
      setMode('otp');
      setSuccessMsg(data.message || 'Code de validation envoyé par e-mail.');
    } catch (error: any) {
      setErrorMsg(error?.message || "Impossible d'envoyer le code OTP.");
    } finally {
      setIsLoading(false);
    }
  };

  // 3b. Save the new password after OTP validation
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!password || password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
      setErrorMsg('Le mot de passe doit contenir au moins 8 caractères, dont une lettre et un chiffre.');
      return;
    }

    setIsLoading(true);

    try {
      await apiPost('/api/auth/reset-password', { email: email.trim().toLowerCase(), password, code: verifiedOtpCode }, 45000);

      setPassword('');
      setVerifiedOtpCode('');
      setOtpCode(['', '', '', '', '', '']);
      setMode('login');
      setSuccessMsg('Votre mot de passe a été réinitialisé. Vous pouvez vous connecter.');
    } catch (error: any) {
      setErrorMsg(error?.message || 'Réinitialisation impossible.');
    } finally {
      setIsLoading(false);
    }
  };

  // 4. OTP Verification Handling
  const handleVerifyOtp = async (codeOverride?: string) => {
    const codeEntered = codeOverride ?? otpCode.join('');
    setErrorMsg('');

    if (codeEntered.length < 6) {
      setErrorMsg('Veuillez entrer le code de sécurité à 6 chiffres entier.');
      return;
    }

    setIsLoading(true);

    try {
      if (otpReason === 'register' && pendingUser) {
        const data = await apiPost('/api/auth/register', { ...pendingUser, password, code: codeEntered }, 45000);

        // Token gardé en mémoire (pas dans localStorage) ; cookie httpOnly posé
        // par le serveur pour la persistance après rechargement.
        setAuthToken(data.token);
        setSuccessMsg('Votre compte Plume a été créé et activé avec succès !');
        onRegisterSuccess(data.user);
      } else {
        // Réinitialisation : on VÉRIFIE le code côté serveur AVANT de passer à
        // l'écran du nouveau mot de passe (un code faux est détecté tout de suite,
        // sans consommer l'OTP — il sera consommé à l'étape finale).
        await apiPost('/api/auth/verify-otp', { email: email.trim().toLowerCase(), code: codeEntered }, 45000);
        setVerifiedOtpCode(codeEntered);
        setPassword('');
        setOtpCode(['', '', '', '', '', '']);
        setMode('new-password');
        setSuccessMsg('Code validé. Choisissez maintenant un nouveau mot de passe.');
      }
    } catch (error: any) {
      setErrorMsg(error?.message || (otpReason === 'register' ? 'Inscription impossible.' : 'Code invalide ou expiré.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setIsLoading(true);
    try {
      const data = await apiPost('/api/auth/otp/request', { email: email.trim().toLowerCase(), reason: otpReason }, 45000);
      setSuccessMsg(data.message || 'Nouveau code OTP envoyé par e-mail.');
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (error: any) {
      setErrorMsg(error?.message || "Impossible de renvoyer le code OTP.");
    } finally {
      setIsLoading(false);
    }
  };

  // Distribue une suite de chiffres (saisie OU collage) à partir d'une case.
  const fillOtpFrom = (digits: string, startIdx: number) => {
    const clean = digits.replace(/\D/g, '');
    if (!clean) return;
    const newOtp = [...otpCode];
    let i = startIdx;
    for (const ch of clean) {
      if (i > 5) break;
      newOtp[i] = ch;
      i++;
    }
    setOtpCode(newOtp);
    // Focus la prochaine case vide (ou la dernière remplie).
    const nextIdx = Math.min(i, 5);
    document.getElementById(`otp-input-${nextIdx}`)?.focus();
    // Auto-validation dès que les 6 chiffres sont saisis.
    const joined = newOtp.join('');
    if (joined.length === 6 && !newOtp.includes('')) {
      handleVerifyOtp(joined);
    }
  };

  const handleOtpChange = (value: string, idx: number) => {
    if (value === '') {
      const newOtp = [...otpCode];
      newOtp[idx] = '';
      setOtpCode(newOtp);
      return;
    }
    // Collage d'un code complet dans une case → réparti sur les suivantes.
    if (value.length > 1) {
      fillOtpFrom(value, idx);
      return;
    }
    if (isNaN(Number(value))) return;
    fillOtpFrom(value, idx);
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>, idx: number) => {
    const pasted = e.clipboardData.getData('text');
    if (/\d/.test(pasted)) {
      e.preventDefault();
      fillOtpFrom(pasted, idx);
    }
  };

  const handleOtpKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, idx: number) => {
    if (e.key === 'Backspace' && !otpCode[idx] && idx > 0) {
      const prevInput = document.getElementById(`otp-input-${idx - 1}`);
      prevInput?.focus();
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center lg:p-8 bg-[#FAF8FD] dark:bg-[#14100D] animate-fade-in text-[#241A14] dark:text-[#F1E8DA]">
      <div className="w-full lg:max-w-[1240px] lg:grid lg:grid-cols-[1.05fr_1fr] lg:min-h-[640px] lg:rounded-[28px] lg:overflow-hidden lg:border-[1.5px] lg:border-[#ECE7F3] lg:shadow-[0_2px_12px_rgba(124,58,237,0.08)] bg-[#FAF8FD] dark:bg-[#14100D] dark:lg:border-[#3A2F27] dark:lg:shadow-none">

      {/* Panneau de MARQUE (desktop) : une page de carnet cobalt, livres poses
          de travers, etiquettes collees, note manuscrite. */}
      <div className="hidden lg:flex flex-col justify-between gap-8 px-14 py-12 bg-[#7C3AED] text-[#FAF8FD] relative overflow-hidden border-r-[1.5px] border-[#ECE7F3]">
        <div className="absolute inset-0 opacity-[0.10] pointer-events-none" style={{ backgroundImage: 'repeating-linear-gradient(0deg, transparent 0 31px, #FAF8FD 31px 32px)' }} />
        <div className="relative z-10 -ml-2"><Logo onDark size="xl" /></div>
        <div className="relative z-10 max-w-md">
          <p className="plume-hand -rotate-2 origin-left text-[28px] leading-none text-[#EBE4FB]">bienvenue à l'atelier,</p>
          <p className="mt-2 font-serif font-bold text-[56px] leading-[0.95] tracking-[-0.035em]">Lis. Écris.<br /><span className="italic font-medium text-[#EBE4FB]">Raconte-toi.</span></p>
          <p className="mt-5 text-[#EBE4FB] text-[15px] leading-relaxed">
            Des milliers de récits à dévorer, un atelier pour écrire les vôtres, et une communauté de lecteurs et d'auteurs. Votre imaginaire prend vie.
          </p>
          <div className="relative mt-8 h-44" aria-hidden="true">
            <div className="absolute left-2 top-4 h-36 w-24 -rotate-6 rounded-md border-[1.5px] border-[#ECE7F3] bg-[#9B78EA] shadow-[0_2px_12px_rgba(124,58,237,0.08)] p-3"><div className="h-1.5 w-12 rounded bg-[#241A14]/70" /><div className="mt-1.5 h-1.5 w-8 rounded bg-[#241A14]/50" /></div>
            <div className="absolute left-24 top-0 h-40 w-28 rotate-2 rounded-md border-[1.5px] border-[#ECE7F3] bg-[#FAF8FD] shadow-[0_2px_12px_rgba(124,58,237,0.08)] p-3"><BookOpen className="h-6 w-6 text-[#7C3AED]" /><div className="mt-14 h-1.5 w-16 rounded bg-[#241A14]/70" /><div className="mt-1.5 h-1.5 w-10 rounded bg-[#241A14]/40" /></div>
            <div className="absolute left-52 top-6 h-32 w-24 rotate-[8deg] rounded-md border-[1.5px] border-[#ECE7F3] bg-[#EBE4FB] shadow-[0_2px_12px_rgba(124,58,237,0.08)] p-3"><PenTool className="h-5 w-5 text-[#241A14]" /></div>
            <span className="absolute left-[200px] -top-3 rotate-[-6deg] rounded-md border-[1.5px] border-[#ECE7F3] bg-[#EBE4FB] px-2.5 py-1 text-[13px] font-extrabold text-[#241A14]">100 % gratuit</span>
            <span className="absolute left-0 bottom-0 rotate-[4deg] rounded-full border-[1.5px] border-[#ECE7F3] bg-[#FAF8FD] px-3 py-1 text-[12px] font-extrabold text-[#241A14] inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" />lecteurs &amp; auteurs</span>
          </div>
        </div>
        <div className={`relative z-10 flex items-center gap-3 ${mode === 'register' ? 'invisible' : ''}`}>
          <span className="plume-hand text-[22px] text-[#EBE4FB] -rotate-1">nouveau ici ?</span>
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setSuccessMsg('');
              setMode('register');
            }}
            className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-[#ECE7F3] bg-[#9B78EA] px-5 py-2.5 text-sm font-extrabold text-[#241A14] shadow-[0_2px_12px_rgba(124,58,237,0.08)] hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition"
          >
            <Feather className="w-4 h-4" /> Inscrivez-vous maintenant
          </button>
        </div>
      </div>

      <div className="flex flex-col items-center justify-center min-h-[90vh] lg:min-h-0 py-8 px-4 sm:px-6 lg:px-12">

      <div className="text-center mb-7 lg:hidden">
        <div className="flex justify-center items-center mb-2">
          <Logo size="2xl" showText={true} />
        </div>
        <p className="plume-hand -rotate-1 text-[22px] leading-tight text-[#9B78EA]">
          Lisez, écrivez, partagez — votre imaginaire prend vie.
        </p>
      </div>

      {/* Main card panel. Sur desktop : plus large, plus aere, champs et titres
          agrandis (variantes lg: ciblant les input/h2/label descendants) pour un
          vrai rendu web ; sur mobile, la carte compacte reste identique. */}
      <div className="w-full max-w-sm lg:max-w-[420px] bg-[#FAF8FD] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[22px] p-6 shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none lg:p-0 lg:shadow-none lg:border-0 lg:bg-transparent lg:dark:bg-transparent relative overflow-hidden transition-all duration-300 lg:[&_h2]:text-[34px]">
        
        {/* Decorative Top Accent line (masque sur desktop : la carte englobante
            porte deja son propre cadre). */}
        
        {/* Global Loading screen */}
        {isLoading && (
          <div className="absolute inset-0 bg-[#FAF8FD]/90 dark:bg-[#14100D]/90 z-50 flex flex-col items-center justify-center space-y-3">
            <div className="w-8 h-8 rounded-full border-t-2 border-r-2 border-[#7C3AED] animate-spin" />
            <p className="plume-hand text-[22px] text-[#7C3AED] dark:text-[#B9A2F1]">Traitement en cours…</p>
          </div>
        )}

        {/* 1. LOGIN MODE */}
        {mode === 'login' && (
          <div className="space-y-5 animate-fade-in">
            <div className="text-left">
              <h2 className="font-serif text-[28px] font-bold leading-[1.02] tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA]">Heureux de vous revoir !</h2>
              <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992] mt-1.5 leading-snug">Saisissez vos accès pour reprendre vos lectures.</p>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA]">Adresse e-mail</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-3.5 flex items-center text-[#6B5A48] dark:text-[#B8A992]">
                    <Mail className="w-4 h-4" />
                  </span>
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nom@exemple.com"
                    className="w-full pl-10 pr-4 h-12 bg-[#FAF8FD] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[14px] text-[15px] placeholder:text-[#6B5A48] dark:placeholder:text-[#B8A992] focus:ring-2 focus:ring-[#7C3AED]/50 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA]">Mot de passe</label>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg('');
                      setMode('forgot');
                    }}
                    className="min-h-[32px] text-[13px] font-bold text-[#7C3AED] dark:text-[#B9A2F1] underline underline-offset-4"
                  >
                    Oublié ?
                  </button>
                </div>
                <div className="relative">
                  <span className="absolute inset-y-0 left-3.5 flex items-center text-[#6B5A48] dark:text-[#B8A992]">
                    <Lock className="w-4 h-4" />
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-10 h-12 bg-[#FAF8FD] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[14px] text-[15px] placeholder:text-[#6B5A48] dark:placeholder:text-[#B8A992] focus:ring-2 focus:ring-[#7C3AED]/50 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-1 w-11 flex items-center justify-center text-[#6B5A48] hover:text-[#241A14] dark:text-[#B8A992]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="text-[13px] p-3 bg-[#FFE1D8] dark:bg-[#3A1E16] border-[1.5px] border-[#ECE7F3] dark:border-[#9B78EA] text-[#8A2410] dark:text-[#FFB3A1] rounded-[14px] font-semibold">
                  {errorMsg}
                </div>
              )}

              {successMsg && (
                <div className="text-[13px] p-3 bg-[#FFF3C4] dark:bg-[#2E2610] border-[1.5px] border-[#ECE7F3] dark:border-[#EBE4FB] text-[#241A14] dark:text-[#FFE89A] rounded-[14px] font-semibold">
                  {successMsg}
                </div>
              )}

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-full border-[1.5px] border-[#ECE7F3] bg-[#9B78EA] text-[#241A14] text-[15px] font-extrabold shadow-[0_2px_12px_rgba(124,58,237,0.08)] hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <span>S'authentifier</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {GOOGLE_ENABLED && (
              <>
                <div className="flex items-center gap-3 py-0.5">
                  <span className="h-[1.5px] flex-1 bg-[#CDBFAE] dark:bg-[#3A2F27]" />
                  <span className="plume-hand text-[20px] text-[#6B5A48] dark:text-[#B8A992]">ou</span>
                  <span className="h-[1.5px] flex-1 bg-[#CDBFAE] dark:bg-[#3A2F27]" />
                </div>
                <GoogleSignInButton
                  text="signin_with"
                  onLoadingChange={setIsLoading}
                  onError={(m) => setErrorMsg(m)}
                  onSuccess={(user, token) => { setAuthToken(token); onLoginSuccess(user); }}
                />
              </>
            )}

            <div className="pt-2 text-center">
              <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992]">
                Nouveau membre sur Plume ?{' '}
                <button
                  onClick={() => {
                    setErrorMsg('');
                    setSuccessMsg('');
                    setMode('register');
                  }}
                  className="font-extrabold text-[#7C3AED] dark:text-[#B9A2F1] underline underline-offset-4"
                >
                  S'inscrire gratuitement
                </button>
              </p>
            </div>
          </div>
        )}

        {/* 2. REGISTRATION MODE */}
        {mode === 'register' && (
          <div className="space-y-4 animate-fade-in">
            <div className="text-left">
              <h2 className="font-serif text-[28px] font-bold leading-[1.02] tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA]">Créer mon profil</h2>
              <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992] mt-1.5 leading-snug">Rejoignez l'archipel des conteurs francophones.</p>
            </div>

            <form onSubmit={handlePreRegister} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA]">Nom de plume</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-3.5 flex items-center text-[#6B5A48] dark:text-[#B8A992]">
                    <UserIcon className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    name="username"
                    autoComplete="username"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Alex_Plume_21"
                    className="w-full pl-10 pr-4 h-12 bg-[#FAF8FD] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[14px] text-[15px] placeholder:text-[#6B5A48] dark:placeholder:text-[#B8A992] focus:ring-2 focus:ring-[#7C3AED]/50 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA]">E-mail de contact</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-3.5 flex items-center text-[#6B5A48] dark:text-[#B8A992]">
                    <Mail className="w-4 h-4" />
                  </span>
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="contact@plume.ovh"
                    className="w-full pl-10 pr-4 h-12 bg-[#FAF8FD] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[14px] text-[15px] placeholder:text-[#6B5A48] dark:placeholder:text-[#B8A992] focus:ring-2 focus:ring-[#7C3AED]/50 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA]">Mot de passe</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="new-password"
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    aria-describedby="register-password-hint"
                    className="w-full px-3 pr-12 h-12 bg-[#FAF8FD] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[14px] text-[15px] placeholder:text-[#6B5A48] dark:placeholder:text-[#B8A992] focus:ring-2 focus:ring-[#7C3AED]/50 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-1 w-11 flex items-center justify-center text-[#6B5A48] hover:text-[#241A14] dark:text-[#B8A992]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                  <p id="register-password-hint" className="text-[12px] leading-snug text-[#6B5A48] dark:text-[#B8A992] pl-1">8 caractères minimum, dont une lettre et un chiffre.</p>
              </div>
              </div>

              <div className="space-y-1">
                <label className="text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA]">Date de naissance</label>
                <input
                  type="date"
                  lang="fr-FR"
                  aria-label="Date de naissance (jj/mm/aaaa)"
                  required
                  value={birthDate}
                  max={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full px-3 h-12 bg-[#FAF8FD] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[14px] text-[15px] placeholder:text-[#6B5A48] dark:placeholder:text-[#B8A992] focus:ring-2 focus:ring-[#7C3AED]/50 focus:outline-hidden text-[#241A14] dark:text-[#F1E8DA]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA] block mb-1">Genre</label>
                <div role="radiogroup" aria-label="Genre" className="grid grid-cols-2 gap-1.5 text-center">
                  {GENDER_CHOICES.map(({ value: g, label }) => (
                    <button
                      type="button"
                      key={g}
                      role="radio"
                      aria-checked={gender === g}
                      onClick={() => setGender(g)}
                      className={`min-h-[44px] rounded-full text-[14px] font-bold transition-all border-[1.5px] ${
                        gender === g
                          ? 'bg-[#7C3AED] text-[#FAF8FD] border-[#ECE7F3]'
                          : 'bg-[#F5F2FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border-transparent dark:border-[#3A2F27]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA] block mb-1">Type d'affinité</label>
                <div className="grid grid-cols-2 gap-1.5 text-center">
                  {(['Lecteur', 'Auteur'] as const).map((r) => (
                    <button
                      type="button"
                      key={r}
                      onClick={() => setRole(r)}
                      className={`min-h-[44px] rounded-full text-[14px] font-bold transition-all border-[1.5px] ${
                        role === r
                          ? 'bg-[#7C3AED] text-[#FAF8FD] border-[#ECE7F3]'
                          : 'bg-[#F5F2FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border-transparent dark:border-[#3A2F27]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tag/Genres choices */}
              <div className="space-y-1">
                <label className="text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA]">Genres d'intérêt <span className="plume-hand text-[18px] font-normal text-[#9B78EA]">facultatif</span></label>
                <div className="flex flex-wrap gap-1.5">
                  {GENRE_OPTIONS.map((g) => {
                    const isSel = favoriteGenres.includes(g);
                    return (
                      <button
                        type="button"
                        key={g}
                        onClick={() => handleToggleGenre(g)}
                        className={`min-h-[36px] text-[13px] px-3.5 rounded-full font-semibold transition-all border-[1.5px] ${
                          isSel
                            ? 'bg-[#EBE4FB] text-[#241A14] border-[#ECE7F3]'
                            : 'bg-[#FAF8FD] dark:bg-[#1E1814] text-[#6B5A48] dark:text-[#B8A992] hover:text-[#241A14] border-[#CDBFAE] dark:border-[#3A2F27]'
                        }`}
                      >
                        {g}
                      </button>
                    );
                  })}
                </div>
              </div>

              {errorMsg && (
                <div className="text-[13px] p-3 bg-[#FFE1D8] dark:bg-[#3A1E16] border-[1.5px] border-[#ECE7F3] dark:border-[#9B78EA] text-[#8A2410] dark:text-[#FFB3A1] rounded-[14px] font-semibold">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-full border-[1.5px] border-[#ECE7F3] bg-[#9B78EA] text-[#241A14] text-[15px] font-extrabold shadow-[0_2px_12px_rgba(124,58,237,0.08)] hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <span>Créer mon compte</span>
                <Sparkles className="w-3.5 h-3.5" />
              </button>
            </form>

            {/* La connexion Google est proposee uniquement a la CONNEXION, pas a
                l'inscription (le formulaire ci-dessus suffit pour creer un compte). */}

            <div className="pt-1 text-center">
              <button
                onClick={() => {
                  setErrorMsg('');
                  setMode('login');
                }}
                className="min-h-[44px] text-[14px] font-semibold text-[#6B5A48] dark:text-[#B8A992] hover:text-[#241A14] dark:hover:text-white underline underline-offset-4 flex items-center justify-center gap-1.5 mx-auto"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Déjà membre ? Se connecter</span>
              </button>
            </div>
          </div>
        )}

        {/* 3. FORGOT PASSWORD MODE */}
        {mode === 'forgot' && (
          <div className="space-y-4 animate-fade-in">
            <div className="text-left">
              <h2 className="font-serif text-[28px] font-bold leading-[1.02] tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA]">Mot de passe oublié</h2>
              <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992] mt-1.5 leading-snug">
                Nous allons vous envoyer un code OTP de secours pour vérifier votre identité.
              </p>
            </div>

            <form onSubmit={handleRequestPasswordReset} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA]">Saisissez votre e-mail</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-3.5 flex items-center text-[#6B5A48] dark:text-[#B8A992]">
                    <Mail className="w-4 h-4" />
                  </span>
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nom@exemple.com"
                    className="w-full pl-10 pr-4 h-12 bg-[#FAF8FD] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[14px] text-[15px] placeholder:text-[#6B5A48] dark:placeholder:text-[#B8A992] focus:ring-2 focus:ring-[#7C3AED]/50 focus:outline-hidden"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="text-[13px] p-3 bg-[#FFE1D8] dark:bg-[#3A1E16] border-[1.5px] border-[#ECE7F3] dark:border-[#9B78EA] text-[#8A2410] dark:text-[#FFB3A1] rounded-[14px] font-semibold">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-full border-[1.5px] border-[#ECE7F3] bg-[#9B78EA] text-[#241A14] text-[15px] font-extrabold shadow-[0_2px_12px_rgba(124,58,237,0.08)] hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <span>Envoyer le code OTP</span>
                <KeyRound className="w-3.5 h-3.5" />
              </button>
            </form>

            <div className="pt-1 text-center">
              <button
                onClick={() => {
                  setErrorMsg('');
                  setMode('login');
                }}
                className="min-h-[44px] text-[14px] font-semibold text-[#6B5A48] dark:text-[#B8A992] hover:text-[#241A14] dark:hover:text-white underline underline-offset-4 flex items-center justify-center gap-1.5 mx-auto"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Retour au formulaire</span>
              </button>
            </div>
          </div>
        )}

        {/* 3b. NEW PASSWORD MODE */}
        {mode === 'new-password' && (
          <div className="space-y-4 animate-fade-in">
            <div className="text-left">
              <h2 className="font-serif text-[28px] font-bold leading-[1.02] tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA]">Nouveau mot de passe</h2>
              <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992] mt-1.5 leading-snug">
                Votre code OTP est validé. Créez maintenant un nouveau mot de passe.
              </p>
            </div>

            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA]">Nouveau mot de passe</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-3.5 flex items-center text-[#6B5A48] dark:text-[#B8A992]">
                    <Lock className="w-4 h-4" />
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="new-password"
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 caractères (lettre + chiffre)"
                    className="w-full pl-10 pr-10 h-12 bg-[#FAF8FD] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[14px] text-[15px] placeholder:text-[#6B5A48] dark:placeholder:text-[#B8A992] focus:ring-2 focus:ring-[#7C3AED]/50 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-1 w-11 flex items-center justify-center text-[#6B5A48] hover:text-[#241A14] dark:text-[#B8A992]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="text-[13px] p-3 bg-[#FFE1D8] dark:bg-[#3A1E16] border-[1.5px] border-[#ECE7F3] dark:border-[#9B78EA] text-[#8A2410] dark:text-[#FFB3A1] rounded-[14px] font-semibold">
                  {errorMsg}
                </div>
              )}

              {successMsg && (
                <div className="text-[13px] p-3 bg-[#FFF3C4] dark:bg-[#2E2610] border-[1.5px] border-[#ECE7F3] dark:border-[#EBE4FB] text-[#241A14] dark:text-[#FFE89A] rounded-[14px] font-semibold">
                  {successMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-[48px] rounded-full border-[1.5px] border-[#ECE7F3] bg-[#9B78EA] text-[#241A14] text-[15px] font-extrabold shadow-[0_2px_12px_rgba(124,58,237,0.08)] hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <span>{isLoading ? 'Réinitialisation...' : 'Réinitialiser le mot de passe'}</span>
                <Check className="w-4 h-4" />
              </button>
            </form>

            <div className="pt-1 text-center">
              <button
                onClick={() => {
                  setErrorMsg('');
                  setSuccessMsg('');
                  setPassword('');
                  setMode('login');
                }}
                className="min-h-[44px] text-[14px] font-semibold text-[#6B5A48] dark:text-[#B8A992] hover:text-[#241A14] dark:hover:text-white underline underline-offset-4 flex items-center justify-center gap-1.5 mx-auto"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Retour à la connexion</span>
              </button>
            </div>
          </div>
        )}

        {/* 4. OTP DOUBLE-FACTOR CONFIRMATION MODE */}
        {mode === 'otp' && (
          <div className="space-y-5 animate-fade-in">
            <div className="text-left">
              <div className="inline-flex p-3 rounded-full border-[1.5px] border-[#ECE7F3] bg-[#EBE4FB] text-[#241A14] mb-3 -rotate-6">
                <KeyRound className="w-6 h-6" />
              </div>
              <h2 className="font-serif text-[28px] font-bold leading-[1.02] tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA]">Code de validation</h2>
              <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992] mt-1.5 leading-snug">
                Saisissez le code de validation reçu à <span className="font-bold text-[#241A14] dark:text-[#F1E8DA]">{email}</span>.
              </p>
            </div>

            {/* In-app visual simulation feedback helper */}
            <div className="p-3 bg-[#EBE4FB] dark:bg-[#5626A8]/40 border-[1.5px] border-[#7C3AED] dark:border-[#B9A2F1]/50 rounded-[14px] text-left rotate-[-0.5deg]">
              <p className="text-[13px] leading-relaxed text-[#5626A8] dark:text-[#EBE4FB]">
                <span className="font-extrabold">E-mail envoyé.</span><br />
                {successMsg || 'Saisissez le code de validation à 6 chiffres reçu par e-mail.'}
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex justify-center items-center gap-2">
                {otpCode.map((digit, idx) => (
                  <input
                    key={idx}
                    id={`otp-input-${idx}`}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    maxLength={6}
                    value={digit}
                    onKeyDown={(e) => handleOtpKeyDown(e, idx)}
                    onPaste={(e) => handleOtpPaste(e, idx)}
                    onChange={(e) => handleOtpChange(e.target.value, idx)}
                    className="w-11 h-14 bg-[#FAF8FD] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[12px] text-center font-serif text-[22px] font-bold focus:ring-2 focus:ring-[#7C3AED]/50 focus:outline-hidden"
                  />
                ))}
              </div>

              {errorMsg && (
                <div className="text-[13px] p-3 bg-[#FFE1D8] dark:bg-[#3A1E16] border-[1.5px] border-[#ECE7F3] dark:border-[#9B78EA] text-[#8A2410] dark:text-[#FFB3A1] rounded-[14px] font-semibold text-center">
                  {errorMsg}
                </div>
              )}


              <button
                onClick={() => handleVerifyOtp()}
                disabled={isLoading}
                className="w-full min-h-[48px] rounded-full border-[1.5px] border-[#ECE7F3] bg-[#9B78EA] text-[#241A14] text-[15px] font-extrabold shadow-[0_2px_12px_rgba(124,58,237,0.08)] hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <span>Vérifier le code</span>
                <Check className="w-4 h-4" />
              </button>

              <button
                onClick={handleResendOtp}
                className="w-full min-h-[44px] text-center text-[14px] font-bold text-[#7C3AED] dark:text-[#B9A2F1] underline underline-offset-4"
              >
                Renvoyer le code OTP
              </button>

              <button
                type="button"
                onClick={() => {
                  setOtpCode(['', '', '', '', '', '']);
                  setErrorMsg('');
                  setSuccessMsg('');
                  // Retour vers l'étape précédente selon le contexte OTP.
                  setMode(otpReason === 'reset' ? 'forgot' : 'register');
                }}
                className="w-full min-h-[44px] flex items-center justify-center gap-1.5 text-[14px] font-semibold text-[#6B5A48] dark:text-[#B8A992] hover:text-[#241A14] dark:hover:text-white transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{otpReason === 'reset' ? "Modifier l'adresse e-mail" : "Retour à l'inscription"}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Liens légaux (requis stores) */}
      <p className="mt-6 max-w-sm text-[12px] leading-relaxed text-[#6B5A48] dark:text-[#B8A992] text-center">
        En continuant, vous acceptez nos{' '}
        <a href="/terms.html" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-[#7C3AED] dark:hover:text-[#B9A2F1]">Conditions d'utilisation</a>
        {' '}et notre{' '}
        <a href="/privacy.html" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-[#7C3AED] dark:hover:text-[#B9A2F1]">Politique de confidentialité</a>.
      </p>
      </div>
      </div>
    </div>
  );
}
