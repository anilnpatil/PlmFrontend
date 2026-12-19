import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from './auth.service';

@Component({
  selector: 'app-register-page',
  imports: [FormsModule, RouterLink],
  template: `
    <main class="register-page">
      <form class="register-card" (ngSubmit)="submit()" #form="ngForm">
        <p class="eyebrow">PROJECT LIFECYCLE MANAGEMENT</p>
        <h1>Create account</h1>
        <label for="fullName">Full name</label>
        <input id="fullName" name="fullName" [(ngModel)]="fullName" required maxlength="120" />
        <label for="email">Email</label>
        <input id="email" name="email" type="email" [(ngModel)]="email" required email maxlength="254" />
        <label for="mobileNumber">Mobile number</label>
        <input id="mobileNumber" name="mobileNumber" type="tel" [(ngModel)]="mobileNumber"
          maxlength="25" placeholder="+91 98765 43210" />
        <label for="password">Password</label>
        <div class="password-input">
          <input id="password" name="password" [type]="passwordVisible() ? 'text' : 'password'"
            [(ngModel)]="password" required minlength="12" maxlength="72" autocomplete="new-password" />
          <button type="button" (click)="togglePasswordVisibility()">
            {{ passwordVisible() ? 'Hide' : 'View' }}
          </button>
        </div>
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        @if (message()) { <p class="message" role="status">{{ message() }}</p> }
        <button type="submit" [disabled]="form.invalid || submitting()">
          {{ submitting() ? 'Creating account…' : 'Create account' }}
        </button>
        <a routerLink="/login">Back to sign in</a>
      </form>
    </main>
  `,
  styles: [`
    :host { display: block; min-height: 100vh; }
    .register-page { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #f5f7fb; }
    .register-card { box-sizing: border-box; width: min(100%, 460px); display: grid; gap: 10px;
      padding: 36px; background: white; border: 1px solid #e4e8ef; border-radius: 16px; }
    .eyebrow { margin: 0; color: #5267a9; font-size: 12px; font-weight: 700; letter-spacing: .08em; }
    h1 { margin: 4px 0 8px; }
    label { color: #344158; font-size: 14px; font-weight: 600; }
    input { box-sizing: border-box; width: 100%; padding: 12px; border: 1px solid #cbd3e0; border-radius: 8px; font: inherit; }
    .password-input { display: grid; grid-template-columns: 1fr auto; }
    .password-input input { border-radius: 8px 0 0 8px; }
    .password-input button { border: 1px solid #cbd3e0; border-left: 0; border-radius: 0 8px 8px 0;
      background: #f7f8fb; color: #4057a5; }
    button, a { font: inherit; }
    form > button { margin-top: 8px; padding: 12px; border: 0; border-radius: 8px;
      background: #4057a5; color: white; font-weight: 700; cursor: pointer; }
    a { text-align: center; color: #4057a5; text-decoration: none; }
    button:disabled { opacity: .6; }
    .error { color: #a52d39; } .message { color: #197048; }
  `],
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly passwordVisible = signal(false);
  protected readonly submitting = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected fullName = '';
  protected email = '';
  protected mobileNumber = '';
  protected password = '';

  protected submit(): void {
    this.error.set('');
    this.submitting.set(true);
    this.auth.register({
      fullName: this.fullName.trim(),
      email: this.email.trim(),
      mobileNumber: this.mobileNumber.trim(),
      password: this.password,
    }).subscribe({
      next: () => {
        this.message.set('Account created. You can now sign in.');
        this.submitting.set(false);
      },
      error: (error: unknown) => {
        this.error.set(error instanceof HttpErrorResponse
          ? error.error?.detail || 'Unable to create account.'
          : 'Unable to create account.');
        this.submitting.set(false);
      },
    });
  }

  protected togglePasswordVisibility(): void {
    this.passwordVisible.update((visible) => !visible);
  }
}
