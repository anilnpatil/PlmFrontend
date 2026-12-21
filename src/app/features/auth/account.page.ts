import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { AuthService } from './auth.service';

@Component({
  selector: 'app-account-page',
  imports: [FormsModule],
  template: `
    <main class="account-page">
      <header><p>ACCOUNT</p><h1>My profile</h1></header>
      <section class="panel">
        <h2>Account details</h2>
        <dl>
          <div><dt>Name</dt><dd>{{ auth.user()?.fullName }}</dd></div>
          <div><dt>Email</dt><dd>{{ auth.user()?.email }}</dd></div>
          <div><dt>Mobile</dt><dd>{{ auth.user()?.mobileNumber || 'Not provided' }}</dd></div>
          <div><dt>Roles</dt><dd>{{ auth.user()?.roles?.join(', ') || 'No roles assigned' }}</dd></div>
        </dl>
      </section>
      <form class="panel" (ngSubmit)="changePassword()" #form="ngForm">
        <h2>Change password</h2>
        @for (field of passwordFields; track field.name) {
          <label [for]="field.name">{{ field.label }}
            <span class="password-input">
              <input [id]="field.name" [name]="field.name" [type]="visible[field.name] ? 'text' : 'password'"
                [(ngModel)]="passwords[field.name]" required minlength="8" maxlength="72"
                [autocomplete]="field.name === 'currentPassword' ? 'current-password' : 'new-password'" />
              <button type="button" class="password-toggle" (click)="toggle(field.name)"
                [attr.aria-label]="visible[field.name] ? 'Hide password' : 'View password'">
                @if (visible[field.name]) {
                  <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">
                    <path d="M3 3l18 18M10.58 10.59a2 2 0 002.83 2.83M9.88 5.07A10.9 10.9 0 0112 4.75c5.5 0 9.5 4.25 10.5 7.25a10.4 10.4 0 01-2.16 3.75M6.61 6.61A10.7 10.7 0 001.5 12c1 3 5 7.25 10.5 7.25a10.6 10.6 0 003.18-.48"/>
                  </svg>
                } @else {
                  <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">
                    <path d="M1.5 12c1-3 5-7.25 10.5-7.25S21.5 9 22.5 12c-1 3-5 7.25-10.5 7.25S2.5 15 1.5 12zM12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z"/>
                  </svg>
                }
              </button>
            </span>
          </label>
        }
        @if (message()) { <p class="message" role="status">{{ message() }}</p> }
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        <button type="submit" [disabled]="form.invalid || busy()">Update password</button>
      </form>
    </main>
  `,
  styles: [`
    .account-page { max-width: 760px; margin: 40px auto; padding: 0 24px; }
    header p { color: #5267a9; font-size: 12px; font-weight: 700; letter-spacing: .08em; }
    .panel { margin: 20px 0; padding: 22px; border: 1px solid #e1e6ee; border-radius: 12px; background: white; }
    h2 { margin: 0 0 16px; }
    dl { display: grid; gap: 12px; } dl div { display: grid; grid-template-columns: 120px 1fr; }
    dt { color: #64728a; } dd { margin: 0; font-weight: 600; }
    form { display: grid; gap: 12px; }
    label { display: grid; gap: 6px; color: #344158; font-size: 14px; font-weight: 600; }
    .password-input { display: grid; grid-template-columns: 1fr 44px; border: 1px solid #cbd3e0; border-radius: 7px; background: #fff; transition: border-color 150ms ease, box-shadow 150ms ease; }
    .password-input:focus-within { border-color: #4057a5; box-shadow: 0 0 0 3px #4057a521; }
    input { box-sizing: border-box; width: 100%; padding: 10px; border: 1px solid #cbd3e0;
      border: 0; border-radius: 7px 0 0 7px; font: inherit; }
    .password-input input:focus-visible { outline: none; }
    .password-input button { width: 44px; border: 0; border-radius: 0 7px 7px 0;
      background: #f7f8fb; color: #4057a5; display: grid; place-items: center; padding: 0; }
    .password-toggle svg { width: 20px; height: 20px; fill: none; stroke: currentColor;
      stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    form > button { width: fit-content; margin-top: 4px; padding: 10px 14px; border: 0;
      border-radius: 7px; background: #4057a5; color: white; font: inherit; }
    button:disabled { opacity: .6; }
    .error { color: #a52d39; } .message { color: #197048; }
  `],
})
export class AccountPage {
  protected readonly auth = inject(AuthService);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly passwordFields = [
    { name: 'currentPassword', label: 'Current password' },
    { name: 'newPassword', label: 'New password' },
    { name: 'confirmPassword', label: 'Confirm new password' },
  ];
  protected passwords: Record<string, string> = {
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  };
  protected visible: Record<string, boolean> = {
    currentPassword: false,
    newPassword: false,
    confirmPassword: false,
  };

  protected toggle(field: string): void {
    this.visible = { ...this.visible, [field]: !this.visible[field] };
  }

  protected changePassword(): void {
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    this.auth.changePassword({
      currentPassword: this.passwords['currentPassword'],
      newPassword: this.passwords['newPassword'],
      confirmPassword: this.passwords['confirmPassword'],
    }).subscribe({
      next: () => {
        this.passwords = { currentPassword: '', newPassword: '', confirmPassword: '' };
        this.message.set('Password changed successfully.');
        this.busy.set(false);
      },
      error: (error: unknown) => {
        this.error.set(error instanceof HttpErrorResponse
          ? error.error?.detail || 'Unable to change password.'
          : 'Unable to change password.');
        this.busy.set(false);
      },
    });
  }
}
