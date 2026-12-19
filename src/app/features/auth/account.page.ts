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
                [(ngModel)]="passwords[field.name]" required minlength="12" maxlength="72"
                [autocomplete]="field.name === 'currentPassword' ? 'current-password' : 'new-password'" />
              <button type="button" (click)="toggle(field.name)">
                {{ visible[field.name] ? 'Hide' : 'View' }}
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
    .password-input { display: grid; grid-template-columns: 1fr auto; }
    input { box-sizing: border-box; width: 100%; padding: 10px; border: 1px solid #cbd3e0;
      border-radius: 7px 0 0 7px; font: inherit; }
    .password-input button { border: 1px solid #cbd3e0; border-left: 0; border-radius: 0 7px 7px 0;
      background: #f7f8fb; color: #4057a5; }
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
