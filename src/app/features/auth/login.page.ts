import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ActivatedRoute, Router } from '@angular/router';

import { AuthService } from './auth.service';

@Component({
  selector: 'app-login-page',
  imports: [FormsModule, RouterLink],
  template: `
    <main class="login-page">
      <form class="login-card" (ngSubmit)="submit()" #form="ngForm">
        <p class="eyebrow">PROJECT LIFECYCLE MANAGEMENT</p>
        <h1>Sign in</h1>
        <p class="intro">Use your PLM account to continue.</p>
        @if (sessionMessage()) {
          <p class="session-message" role="status">{{ sessionMessage() }}</p>
        }
        <label for="email">Email</label>
        <input id="email" name="email" type="email" autocomplete="username"
          [(ngModel)]="email" required email />
        <label for="password">Password</label>
        <div class="password-input">
          <input id="password" name="password" [type]="passwordVisible() ? 'text' : 'password'"
            autocomplete="current-password" [(ngModel)]="password" required />
          <button type="button" class="password-toggle" (click)="togglePasswordVisibility()"
            [attr.aria-label]="passwordVisible() ? 'Hide password' : 'View password'">
            @if (passwordVisible()) {
              <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">
                <path d="M3 3l18 18M10.58 10.59a2 2 0 002.83 2.83M9.88 5.07A10.9 10.9 0 0112 4.75c5.5 0 9.5 4.25 10.5 7.25a10.4 10.4 0 01-2.16 3.75M6.61 6.61A10.7 10.7 0 001.5 12c1 3 5 7.25 10.5 7.25a10.6 10.6 0 003.18-.48"/>
              </svg>
            } @else {
              <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">
                <path d="M1.5 12c1-3 5-7.25 10.5-7.25S21.5 9 22.5 12c-1 3-5 7.25-10.5 7.25S2.5 15 1.5 12zM12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z"/>
              </svg>
            }
          </button>
        </div>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        <button type="submit" [disabled]="form.invalid || submitting()">
          {{ submitting() ? 'Signing in…' : 'Sign in' }}
        </button>
        <a routerLink="/register">Create a new account</a>
      </form>
    </main>
  `,
  styles: [`
    :host { display: block; min-height: 100vh; }
    .login-page { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #f5f7fb; }
    .login-card { box-sizing: border-box; width: min(100%, 420px); padding: 36px; display: grid; gap: 12px; background: #fff; border: 1px solid #e4e8ef; border-radius: 16px; box-shadow: 0 16px 48px #1b2b4514; }
    .eyebrow { margin: 0; color: #5267a9; font-size: 12px; font-weight: 700; letter-spacing: .08em; }
    h1 { margin: 4px 0 0; color: #17233b; }
    .intro { margin: 0 0 8px; color: #617087; }
    .password-input { display: grid; grid-template-columns: 1fr 44px; border: 1px solid #cbd3e0; border-radius: 8px; background: #fff; transition: border-color 150ms ease, box-shadow 150ms ease; }
    .password-input:focus-within { border-color: #4057a5; box-shadow: 0 0 0 3px #4057a521; }
    .password-input input { border: 0; border-radius: 7px 0 0 7px; }
    .password-input input:focus-visible { outline: none; }
    .password-toggle { width: 44px; margin: 0; border: 0; border-radius: 0 7px 7px 0;
      background: #f7f8fb; color: #4057a5; display: grid; place-items: center; padding: 0; }
    .password-toggle svg { width: 20px; height: 20px; fill: none; stroke: currentColor;
      stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    a { text-align: center; color: #4057a5; text-decoration: none; }
    .session-message { margin: 0 0 4px; padding: 10px 12px; border-radius: 8px; background: #fff7e6; color: #8a5a00; font-size: 14px; }
    label { color: #344158; font-size: 14px; font-weight: 600; }
    input { box-sizing: border-box; width: 100%; padding: 12px; border: 1px solid #cbd3e0; border-radius: 8px; font: inherit; }
    button { margin-top: 8px; padding: 12px; border: 0; border-radius: 8px; background: #4057a5; color: white; font: inherit; font-weight: 700; cursor: pointer; }
    button:disabled { opacity: .6; cursor: wait; }
    .error { margin: 0; color: #a52d39; font-size: 14px; }
  `],
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected email = '';
  protected password = '';
  protected readonly error = signal('');
  protected readonly submitting = signal(false);
  protected readonly passwordVisible = signal(false);
  protected readonly sessionMessage = signal(
    this.route.snapshot.queryParamMap.get('reason') === 'idle'
      || this.auth.sessionExpiredByIdle()
      ? 'You were signed out after 5 minutes of inactivity.'
      : '',
  );

  protected submit(): void {
    this.error.set('');
    this.submitting.set(true);
    this.auth.login(this.email.trim(), this.password).subscribe({
      next: () => {
        void this.router.navigateByUrl('/');
      },
      error: (error: unknown) => {
        this.error.set(
          error instanceof HttpErrorResponse && error.status === 401
            ? 'Email or password is incorrect, or the account is inactive.'
            : 'Unable to sign in. Please try again later.',
        );
        this.submitting.set(false);
      },
      complete: () => this.submitting.set(false),
    });
  }

  protected togglePasswordVisibility(): void {
    this.passwordVisible.update((visible) => !visible);
  }
}
