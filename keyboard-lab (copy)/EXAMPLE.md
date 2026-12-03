# Exemplo opcional: realçar três letras prováveis

O starter não aplica uma intervenção. Este exemplo pode ser usado para explorar uma hipótese, mas não é uma solução comprovada.

Acrescente ao método `update` em `our-script.js`, mantendo a atualização da tecla Concluir:

```js
const likely = Object.entries(state.nextLetters)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 3)
  .map(([letter]) => letter);
root.querySelectorAll('[data-letter]').forEach(key => {
  key.classList.toggle('likely', likely.includes(key.dataset.letter));
});
```

Em `our-style.css`:

```css
#keyboard.design .key.likely {
  background: #c5e1c9;
  border-color: #36704b;
  font-weight: 750;
}
```

Hipótese: destacar letras prováveis pode diminuir a procura visual sem deslocar os alvos. Compare velocidade e erros com o teclado de referência. Uma indicação errada ou a atenção exigida pelas mudanças pode anular o benefício. O modelo usa só o texto introduzido, não a frase-alvo.
