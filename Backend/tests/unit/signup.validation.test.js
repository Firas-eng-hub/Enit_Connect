const { schemas } = require('../../middlewares/validation');

const student = {
  firstname: 'Amine', lastname: 'Trabelsi', email: 'a@example.com', password: 'Str0ng!pass', type: 'Student',
};
const company = {
  name: 'Acme', email: 'a@example.com', password: 'Str0ng!pass', website: 'https://example.com',
  address: '1 Rue X', city: 'Tunis', country: 'Tunisia', phone: '+21612345678',
};

describe('signup validation', () => {
  it('treats empty optional form fields as not provided', () => {
    const s = schemas.studentSignup.validate({ ...student, class: '', promotion: '' });
    expect(s.error).toBeUndefined();
    expect(s.value.class).toBeUndefined();
    expect(schemas.companySignup.validate({ ...company, about: '' }).error).toBeUndefined();
  });

  it.each(['Hélène', 'Ben Ali', "N'Guessan", 'محمد'])('accepts the name %s', (firstname) => {
    expect(schemas.studentSignup.validate({ ...student, firstname }).error).toBeUndefined();
  });

  it.each(['<b>x</b>', 'Bob1', ''])('rejects the name %p', (firstname) => {
    expect(schemas.studentSignup.validate({ ...student, firstname }).error).toBeDefined();
  });
});
