// With or without the lens: one switch, the photo changes colour. The tint itself is in style.css (.stage::after).
const lens = document.querySelector('.switch');
lens.addEventListener('click', () => { const on = lens.getAttribute('aria-checked') !== 'true'; lens.setAttribute('aria-checked', on); document.querySelector('.see').classList.toggle('on', on); });
