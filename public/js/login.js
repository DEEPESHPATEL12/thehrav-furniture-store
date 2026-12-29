import { $, api, formData, me, submitting } from './core.js';

const form = $('form');
// Only follow links back into this site.
function nextPage(user) {
  const next = new URL(new URLSearchParams(location.search).get('next') || (user.role === 'admin' ? '/admin' : '/orders'), location.origin);
  return next.origin === location.origin ? next.href : '/';
}
me.then((user) => user && location.replace(nextPage(user)));

let creating = false;
$('#switch').onclick = () => {
  creating = !creating;
  $('h1').textContent = creating ? 'Create your account' : 'Sign in';
  $('#name-field').hidden = !creating;
  $('#hint').hidden = !creating;
  $('[type=submit]').textContent = creating ? 'Create account' : 'Sign in';
  $('#switch').textContent = creating ? 'I already have an account' : 'Create an account';
  form.elements.password.autocomplete = creating ? 'new-password' : 'current-password';
};
$('#reveal').onclick = (e) => {
  const input = form.elements.password;
  input.type = input.type === 'password' ? 'text' : 'password';
  e.target.textContent = input.type === 'password' ? 'Show password' : 'Hide password';
};
form.onsubmit = (e) => {
  e.preventDefault();
  submitting(form, async () => {
    const { user } = await api(creating ? '/auth/register' : '/auth/login', formData(form));
    location.replace(nextPage(user));
  });
};
