const name = localStorage.getItem("handdimi-active-name");
if (name) {
  document.querySelector(".title").textContent = name;
  document.title = `${name} | HANDDIMI`;
}
