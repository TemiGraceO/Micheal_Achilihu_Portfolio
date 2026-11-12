particlesJS.load('particles-js', 'particles.json', function() {
    console.log('callback - particles.js config loaded');
}
);

const words = ["an Engineer.", "an Expert.", "a Leader.", "a Lifelong Learner.", "Proficient.", "Skilled.", ];
let i=0, j=0;
let currentWord = '';
let isDeleting = false;
const speed = 150;

function type(){
        if(i>=words.length) i = 0;
        currentWord = words[i];

        if(!isDeleting){
            document.getElementById('typing').textContent = currentWord.substring(0, j+1);
            j++;
            if(j === currentWord.length){
                isDeleting = true;
                setTimeout(type, 1500);
                return;
            }
        }
        else{
        document.getElementById('typing').textContent = currentWord.substring(0, j-1);
        j--;
        if(j===0){
            isDeleting = false;
            i++;
        }
    }
    setTimeout(type, speed);
}
type()

document.getElementById("contact-form").addEventListener("submit", function(e) {
  e.preventDefault();

  const form = e.target;
  const data = new FormData(form);

  fetch("https://formspree.io/f/xqaynvng" , {
    method: "POST",
    body: data,
    headers: {
      'Accept': 'application/json'
    }
  }).then(response => {
    if (response.ok) {
      document.getElementById("status-msg").textContent = "Message sent!";
      form.reset();
    } else {
      response.json().then(data => {
        document.getElementById("status-msg").textContent =
          data.errors ? data.errors.map(e => e.message).join(", ") : "Something went wrong.";
      });
    }
  }).catch(error => {
    document.getElementById("status-msg").textContent = "Network error.";
  });
});
const cards = document.querySelectorAll('.exp-card');

window.addEventListener('scroll', () => {
  cards.forEach(card => {
    const rect = card.getBoundingClientRect();
    if (rect.top < window.innerHeight - 100) {
      card.classList.add('visible');
    }
  });
});

function toggleDetails(card) {
  const details = card.querySelector('.exp-details');
  details.classList.toggle('active');
}

const burger = document.getElementById('burger');
const navLinks = document.querySelector('nav ul');

burger.addEventListener('click', (e) => {
  e.stopPropagation(); // Prevent click from reaching the document
  navLinks.classList.toggle('active');
});

document.addEventListener('click', (e) => {
  if (!navLinks.contains(e.target)) {
    navLinks.classList.remove('active');
  }
});



const toggle = document.getElementById('mode-toggle');
const sunIcon = document.getElementById('sun-icon');
const moonIcon = document.getElementById('moon-icon');
const body = document.body;
const header = document.querySelector('.header');
const particles = document.getElementById('particles-js');
const about = document.querySelector('.about');
const contact = document.querySelector('.contact');
const expCards = document.querySelectorAll('.past-experiences .exp-card')
const reElement = document.querySelector('.re');
let isLight = true; // start in light mode

toggle.addEventListener('click', () => {
  const isDark = document.body.classList.toggle('dark');
  isLight = !isDark;

  particlesJS.load(
    'particles-js',
    isDark ? 'darkmode.json' : 'particles.json',
    () => console.log(isDark ? 'Dark' : 'Light', 'particles loaded')
  );
});