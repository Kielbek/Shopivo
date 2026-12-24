import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { LoginResponse, Me, PanelTheme, MfaStatus, SessionInfo, SignInMethods, TotpSetup, UserView } from '@shopivo/shared-models';
import { Observable } from 'rxjs';

export interface RegisterRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  acceptTerms: boolean;
}

@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/auth';

  me(): Observable<Me> {
    return this.http.get<Me>(`${this.base}/me`);
  }

  providers(): Observable<string[]> {
    return this.http.get<string[]>(`${this.base}/providers`);
  }

  register(request: RegisterRequest): Observable<void> {
    return this.http.post<void>(`${this.base}/register`, request);
  }

  verifyEmail(token: string): Observable<void> {
    return this.http.post<void>(`${this.base}/verify-email`, { token });
  }

  resendVerification(email: string): Observable<void> {
    return this.http.post<void>(`${this.base}/verify-email/resend`, { email });
  }

  login(email: string, password: string, rememberMe: boolean): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.base}/login`, { email, password, rememberMe });
  }

  loginMfa(code: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.base}/login/mfa`, { code });
  }

  logout(): Observable<void> {
    return this.http.post<void>(`${this.base}/logout`, null);
  }

  forgotPassword(email: string): Observable<void> {
    return this.http.post<void>(`${this.base}/password/forgot`, { email });
  }

  resetPassword(token: string, newPassword: string): Observable<void> {
    return this.http.post<void>(`${this.base}/password/reset`, { token, newPassword });
  }
}

/** Whether the account can be erased right away (not while the person is the only owner of a store). */
export interface AccountDeletionStatus { hasPassword: boolean; soleOwnerOf: { tenantId: string; name: string }[]; }
/** Password for password accounts, the account's e-mail for Google-only accounts. */
export interface AccountDeletionConfirmation { password?: string; email?: string; note?: string; }

@Injectable({ providedIn: 'root' })
export class AccountApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/account';

  updateProfile(firstName: string, lastName: string, locale: string): Observable<UserView> {
    return this.http.patch<UserView>(`${this.base}/profile`, { firstName, lastName, locale });
  }

  /** Saves the panel's light/dark choice on the account (every device opens the panel with it). */
  setPanelTheme(theme: PanelTheme): Observable<void> {
    return this.http.put<void>(`${this.base}/theme`, { theme });
  }

  /** Sets the profile photo (JPEG or PNG; the server crops it to a square). */
  uploadAvatar(file: File): Observable<{ avatarVersion: number }> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<{ avatarVersion: number }>(`${this.base}/avatar`, form);
  }

  removeAvatar(): Observable<void> {
    return this.http.delete<void>(`${this.base}/avatar`);
  }

  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http.post<void>(`${this.base}/password`, { currentPassword, newPassword });
  }

  signInMethods(): Observable<SignInMethods> {
    return this.http.get<SignInMethods>(`${this.base}/sign-in-methods`);
  }

  /** Marks this session as linking; then the browser goes to the Google sign-in. */
  startGoogleLink(): Observable<void> {
    return this.http.post<void>(`${this.base}/sign-in-methods/google`, {});
  }

  unlinkGoogle(): Observable<void> {
    return this.http.delete<void>(`${this.base}/sign-in-methods/google`);
  }

  sessions(): Observable<SessionInfo[]> {
    return this.http.get<SessionInfo[]>(`${this.base}/sessions`);
  }

  revokeSession(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/sessions/${encodeURIComponent(id)}`);
  }

  revokeOtherSessions(): Observable<void> {
    return this.http.delete<void>(`${this.base}/sessions`);
  }

  /** GDPR: a JSON file with the account's personal data. */
  exportMyData(): Observable<Blob> {
    return this.http.get(`${this.base}/privacy/export`, { responseType: 'blob' });
  }

  deletionStatus(): Observable<AccountDeletionStatus> {
    return this.http.get<AccountDeletionStatus>(`${this.base}/privacy/deletion`);
  }

  deleteAccount(confirmation: AccountDeletionConfirmation): Observable<void> {
    return this.http.post<void>(`${this.base}/privacy/delete`, confirmation);
  }

  requestAccountDeletion(confirmation: AccountDeletionConfirmation): Observable<void> {
    return this.http.post<void>(`${this.base}/privacy/deletion-request`, confirmation);
  }

  mfaStatus(): Observable<MfaStatus> {
    return this.http.get<MfaStatus>(`${this.base}/mfa`);
  }

  startTotpSetup(): Observable<TotpSetup> {
    return this.http.post<TotpSetup>(`${this.base}/mfa/totp/setup`, null);
  }

  confirmTotp(code: string): Observable<{ recoveryCodes: string[] }> {
    return this.http.post<{ recoveryCodes: string[] }>(`${this.base}/mfa/totp/confirm`, { code });
  }

  disableMfa(password: string, code: string): Observable<void> {
    return this.http.post<void>(`${this.base}/mfa/disable`, { password, code });
  }
}
